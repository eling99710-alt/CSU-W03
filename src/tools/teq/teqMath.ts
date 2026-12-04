import { DioxinRawRecord, TefEntry, WHO_2005_TEF } from './teqData';

export type NdMode = 'middle' | 'lower' | 'upper';

export type QcStatus = 'ok' | 'low' | 'high' | 'missing';

export interface QcRange {
  min: number;
  max: number;
}

export interface CalculatedCongenerRow extends DioxinRawRecord {
  normalizedCongener: string;
  group: 'PCDD' | 'PCDF' | null;
  tef: number | null;
  isNd: boolean;
  concNum: number | null;
  dlNum: number | null;
  recoveryNum: number | null;
  cEff: number | null;
  teq: number | null;
  contributionPct: number;
  qcStatus: QcStatus;
  errorMsg: string | null;
}

export interface SampleTeqSummary {
  sample: string;
  totalRows: number;
  validCount: number;
  ndCount: number;
  totalConc: number;
  totalTeq: number;
  qcAlertCount: number;
  errorCount: number;
  rows: CalculatedCongenerRow[];
}

const TEF_MAP = new Map<string, TefEntry>(
  WHO_2005_TEF.map(entry => [entry.congener.toLowerCase(), entry])
);

function cleanString(val: unknown): string {
  return String(val ?? '')
    .trim()
    .replace(/^["']+|["']+$/g, '')
    .trim();
}

function parseOptionalNumber(val: string): number | null {
  const cleaned = cleanString(val);
  if (!cleaned) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

function isNonDetect(val: string): boolean {
  const upper = cleanString(val).toUpperCase();
  return upper === 'ND' || upper === 'N.D.' || upper.startsWith('<');
}

/**
 * 解析 CSV / Excel 二維陣列為 DioxinRawRecord 清單
 */
export function parseDioxinSheetRows(rawRows: unknown[][]): {
  records: DioxinRawRecord[];
  error: string | null;
} {
  const nonEmptyRows = rawRows.filter(
    row => Array.isArray(row) && row.some(cell => cleanString(cell) !== '')
  );

  if (nonEmptyRows.length < 2) {
    return { records: [], error: '檔案內容不足，請確認至少包含標題列與一筆資料列。' };
  }

  const headerRow = nonEmptyRows[0].map(cell => cleanString(cell).toLowerCase());

  const findCol = (candidates: string[]): number =>
    headerRow.findIndex(h => candidates.some(c => h === c || h.includes(c)));

  const sampleIdx = findCol(['sample', '樣品']);
  const congenerIdx = findCol(['congener', '同類物', '化合物']);
  const concIdx = findCol(['conc', '濃度']);
  const dlIdx = findCol(['dl', '偵測極限', 'detection limit']);
  const recoveryIdx = findCol(['recovery', '回收率']);

  if (sampleIdx === -1 || congenerIdx === -1 || concIdx === -1) {
    return {
      records: [],
      error: '找不到必要欄位（Sample、Congener、Conc），請確認標題列名稱是否符合格式。',
    };
  }

  const timestamp = Date.now();
  const records: DioxinRawRecord[] = [];

  for (let i = 1; i < nonEmptyRows.length; i++) {
    const row = nonEmptyRows[i];
    const sample = cleanString(row[sampleIdx]);
    const congener = cleanString(row[congenerIdx]);
    if (!sample && !congener) continue;

    records.push({
      id: `imp-${timestamp}-${i}`,
      sample: sample || `Sample-${i}`,
      congener,
      conc: cleanString(row[concIdx]) || 'ND',
      dl: dlIdx !== -1 ? cleanString(row[dlIdx]) : '',
      recovery: recoveryIdx !== -1 ? cleanString(row[recoveryIdx]) : '',
    });
  }

  if (records.length === 0) {
    return { records: [], error: '未解析到任何有效資料列。' };
  }

  return { records, error: null };
}

/**
 * 依據 ND 模式與回收率 QC 區間計算所有明細與樣品彙總
 */
export function calculateTeqBatch(
  records: DioxinRawRecord[],
  ndMode: NdMode,
  qcRange: QcRange
): SampleTeqSummary[] {
  const sampleMap = new Map<string, CalculatedCongenerRow[]>();

  for (const rec of records) {
    const sampleName = cleanString(rec.sample) || '未命名樣品';
    const congenerClean = cleanString(rec.congener);
    const tefEntry = TEF_MAP.get(congenerClean.toLowerCase()) || null;

    const nd = isNonDetect(rec.conc);
    const concNum = nd ? null : parseOptionalNumber(rec.conc);
    const dlNum = parseOptionalNumber(rec.dl);
    const recoveryNum = parseOptionalNumber(rec.recovery);

    let errorMsg: string | null = null;
    if (!tefEntry) {
      errorMsg = '無法對應 WHO 2005 同類物';
    } else if (!nd && concNum === null) {
      errorMsg = '濃度格式無效（請填數字或 ND）';
    } else if (!nd && concNum !== null && concNum < 0) {
      errorMsg = '濃度不可為負數';
    } else if (nd && ndMode !== 'lower' && (dlNum === null || dlNum < 0)) {
      errorMsg = 'ND 項目缺少有效的偵測極限 (DL)';
    }

    let cEff: number | null = null;
    if (!errorMsg && tefEntry) {
      if (!nd && concNum !== null) {
        cEff = concNum;
      } else if (nd) {
        if (ndMode === 'lower') cEff = 0;
        else if (ndMode === 'middle') cEff = 0.5 * (dlNum ?? 0);
        else cEff = 1.0 * (dlNum ?? 0);
      }
    }

    const teq = cEff !== null && tefEntry ? cEff * tefEntry.tef : null;

    let qcStatus: QcStatus = 'missing';
    if (recoveryNum !== null) {
      if (recoveryNum < qcRange.min) qcStatus = 'low';
      else if (recoveryNum > qcRange.max) qcStatus = 'high';
      else qcStatus = 'ok';
    }

    const calculated: CalculatedCongenerRow = {
      ...rec,
      sample: sampleName,
      normalizedCongener: tefEntry ? tefEntry.congener : congenerClean,
      group: tefEntry ? tefEntry.group : null,
      tef: tefEntry ? tefEntry.tef : null,
      isNd: nd,
      concNum,
      dlNum,
      recoveryNum,
      cEff,
      teq,
      contributionPct: 0,
      qcStatus,
      errorMsg,
    };

    const list = sampleMap.get(sampleName) ?? [];
    list.push(calculated);
    sampleMap.set(sampleName, list);
  }

  const summaries: SampleTeqSummary[] = [];

  for (const [sample, rows] of sampleMap.entries()) {
    let totalConc = 0;
    let totalTeq = 0;
    let validCount = 0;
    let ndCount = 0;
    let qcAlertCount = 0;
    let errorCount = 0;

    for (const r of rows) {
      if (r.isNd) ndCount++;
      if (r.qcStatus === 'low' || r.qcStatus === 'high') qcAlertCount++;
      if (r.errorMsg) errorCount++;
      if (r.cEff !== null && r.teq !== null) {
        validCount++;
        totalConc += r.cEff;
        totalTeq += r.teq;
      }
    }

    const rowsWithPct = rows.map(r => ({
      ...r,
      contributionPct: totalTeq > 0 && r.teq !== null ? (r.teq / totalTeq) * 100 : 0,
    }));

    summaries.push({
      sample,
      totalRows: rows.length,
      validCount,
      ndCount,
      totalConc,
      totalTeq,
      qcAlertCount,
      errorCount,
      rows: rowsWithPct,
    });
  }

  return summaries;
}

export function formatTeqValue(val: number | null, decimals = 4): string {
  if (val === null || !Number.isFinite(val)) return '-';
  if (val === 0) return '0';
  if (Math.abs(val) < 0.0001) return val.toExponential(2);
  return val.toFixed(decimals).replace(/\.?0+$/, '');
}
