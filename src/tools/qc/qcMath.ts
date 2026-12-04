import { QcRawRecord } from './qcData';

export type LimitMode = 'auto' | 'manual';

export interface ManualLimits {
  cl: number;
  lwl: number;
  uwl: number;
  lal: number;
  ual: number;
}

export type QcRuleCode = 'R_ACTION' | 'R_WARNING' | 'R_RUN_7' | 'R_TREND_6';

export type PointSeverity = 'ok' | 'trend' | 'warning' | 'action' | 'invalid';

export interface QcRuleHit {
  code: QcRuleCode;
  label: string;
  severity: 'trend' | 'warning' | 'action';
}

export interface EvaluatedQcPoint extends QcRawRecord {
  value: number | null;
  rules: QcRuleHit[];
  severity: PointSeverity;
}

export interface QcControlStats {
  count: number;
  mean: number;
  sd: number;
  cvPct: number;
  cl: number;
  lwl: number;
  uwl: number;
  lal: number;
  ual: number;
  alertCount: number;
}

function cleanStr(val: unknown): string {
  return String(val ?? '')
    .trim()
    .replace(/^["']+|["']+$/g, '')
    .trim();
}

function formatExcelDate(val: unknown): string {
  if (typeof val === 'number' && Number.isFinite(val) && val > 20000 && val < 80000) {
    // Excel serial date
    const utcDays = Math.floor(val - 25569);
    const d = new Date(utcDays * 86400 * 1000);
    if (!Number.isNaN(d.getTime())) {
      return d.toISOString().slice(0, 10);
    }
  }
  return cleanStr(val);
}

/**
 * 解析 CSV / Excel 二維陣列為 QcRawRecord 清單
 */
export function parseQcSheetRows(rawRows: unknown[][]): {
  records: QcRawRecord[];
  error: string | null;
} {
  const nonEmpty = rawRows.filter(
    row => Array.isArray(row) && row.some(cell => cleanStr(cell) !== '')
  );
  if (nonEmpty.length < 2) {
    return { records: [], error: '檔案內容不足，請確認至少包含標題列與一筆資料列。' };
  }

  const header = nonEmpty[0].map(cell => cleanStr(cell).toLowerCase());
  const findCol = (candidates: string[]) =>
    header.findIndex(h => candidates.some(c => h === c || h.includes(c)));

  const dateIdx = findCol(['date', '日期']);
  const qcSampleIdx = findCol(['qc sample', 'qc', '品管']);
  const elementIdx = findCol(['element', '元素', '項目', '分析物']);
  const recoveryIdx = findCol(['recovery', '回收率', 'value', '數值']);

  if (dateIdx === -1 || recoveryIdx === -1) {
    return {
      records: [],
      error: '找不到必要欄位（Date、Recovery），請確認標題列名稱是否符合格式。',
    };
  }

  const ts = Date.now();
  const records: QcRawRecord[] = [];
  for (let i = 1; i < nonEmpty.length; i++) {
    const row = nonEmpty[i];
    const date = formatExcelDate(row[dateIdx]);
    const recovery = cleanStr(row[recoveryIdx]);
    if (!date && !recovery) continue;

    records.push({
      id: `qc-imp-${ts}-${i}`,
      date: date || `Row-${i}`,
      qcSample: qcSampleIdx !== -1 ? cleanStr(row[qcSampleIdx]) || 'LCS' : 'LCS',
      element: elementIdx !== -1 ? cleanStr(row[elementIdx]) || 'Target' : 'Target',
      recovery,
    });
  }

  if (records.length === 0) {
    return { records: [], error: '未解析到任何有效資料列。' };
  }

  return { records, error: null };
}

/**
 * 依日期由舊到新排序，計算基礎統計、管制線與 4 項品管異常規則
 */
export function evaluateQcSeries(
  records: QcRawRecord[],
  limitMode: LimitMode,
  manualLimits: ManualLimits
): {
  points: EvaluatedQcPoint[];
  stats: QcControlStats;
} {
  const sorted = [...records].sort((a, b) => a.date.localeCompare(b.date));

  const parsedValues = sorted.map(r => {
    const cleaned = cleanStr(r.recovery);
    if (!cleaned) return null;
    const num = Number(cleaned);
    return Number.isFinite(num) ? num : null;
  });

  const validNums = parsedValues.filter((v): v is number => v !== null);
  const count = validNums.length;

  const mean = count > 0 ? validNums.reduce((sum, v) => sum + v, 0) / count : 0;
  const sd =
    count >= 2
      ? Math.sqrt(
          validNums.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) / (count - 1)
        )
      : 0;
  const cvPct = mean !== 0 ? (sd / Math.abs(mean)) * 100 : 0;

  const cl = limitMode === 'auto' ? mean : manualLimits.cl;
  const lwl = limitMode === 'auto' ? mean - 2 * sd : manualLimits.lwl;
  const uwl = limitMode === 'auto' ? mean + 2 * sd : manualLimits.uwl;
  const lal = limitMode === 'auto' ? mean - 3 * sd : manualLimits.lal;
  const ual = limitMode === 'auto' ? mean + 3 * sd : manualLimits.ual;

  const rulesPerIndex: QcRuleHit[][] = sorted.map(() => []);

  // 1. 單點超出管制線 / 警戒線
  sorted.forEach((_, idx) => {
    const val = parsedValues[idx];
    if (val === null) return;

    if (val > ual || val < lal) {
      rulesPerIndex[idx].push({
        code: 'R_ACTION',
        label: val > ual ? '高於管制上限 (UAL)' : '低於管制下限 (LAL)',
        severity: 'action',
      });
    } else if (val > uwl || val < lwl) {
      rulesPerIndex[idx].push({
        code: 'R_WARNING',
        label: val > uwl ? '高於警戒上限 (UWL)' : '低於警戒下限 (LWL)',
        severity: 'warning',
      });
    }
  });

  // 2. 連續 7 點同側偏移 (R_RUN_7) & 連續 6 點單調遞增/遞減 (R_TREND_6)
  // 僅針對有效數值序列依序檢核
  const validIndices: number[] = [];
  parsedValues.forEach((v, idx) => {
    if (v !== null) validIndices.push(idx);
  });

  let aboveRun = 0;
  let belowRun = 0;
  let incRun = 1;
  let decRun = 1;

  for (let k = 0; k < validIndices.length; k++) {
    const idx = validIndices[k];
    const val = parsedValues[idx]!;

    if (val > cl) {
      aboveRun++;
      belowRun = 0;
    } else if (val < cl) {
      belowRun++;
      aboveRun = 0;
    } else {
      aboveRun = 0;
      belowRun = 0;
    }

    if (aboveRun >= 7) {
      rulesPerIndex[idx].push({
        code: 'R_RUN_7',
        label: `連續 ${aboveRun} 點高於中心線`,
        severity: 'trend',
      });
    } else if (belowRun >= 7) {
      rulesPerIndex[idx].push({
        code: 'R_RUN_7',
        label: `連續 ${belowRun} 點低於中心線`,
        severity: 'trend',
      });
    }

    if (k > 0) {
      const prevVal = parsedValues[validIndices[k - 1]]!;
      if (val > prevVal) {
        incRun++;
        decRun = 1;
      } else if (val < prevVal) {
        decRun++;
        incRun = 1;
      } else {
        incRun = 1;
        decRun = 1;
      }

      if (incRun >= 6) {
        rulesPerIndex[idx].push({
          code: 'R_TREND_6',
          label: `連續 ${incRun} 點持續上升`,
          severity: 'trend',
        });
      } else if (decRun >= 6) {
        rulesPerIndex[idx].push({
          code: 'R_TREND_6',
          label: `連續 ${decRun} 點持續下降`,
          severity: 'trend',
        });
      }
    }
  }

  let alertCount = 0;
  const points: EvaluatedQcPoint[] = sorted.map((rec, idx) => {
    const val = parsedValues[idx];
    const rules = rulesPerIndex[idx];
    let severity: PointSeverity = 'ok';

    if (val === null) {
      severity = 'invalid';
    } else if (rules.some(r => r.severity === 'action')) {
      severity = 'action';
    } else if (rules.some(r => r.severity === 'warning')) {
      severity = 'warning';
    } else if (rules.some(r => r.severity === 'trend')) {
      severity = 'trend';
    }

    if (rules.length > 0) alertCount++;

    return {
      ...rec,
      value: val,
      rules,
      severity,
    };
  });

  return {
    points,
    stats: {
      count,
      mean,
      sd,
      cvPct,
      cl,
      lwl,
      uwl,
      lal,
      ual,
      alertCount,
    },
  };
}
