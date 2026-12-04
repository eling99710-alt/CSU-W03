import React, { useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  FileSpreadsheet,
  FileText,
  FlaskConical,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  createBlankSampleRecords,
  createDemoDioxinRecords,
  DioxinRawRecord,
  WHO_2005_TEF,
} from './teqData';
import {
  calculateTeqBatch,
  formatTeqValue,
  NdMode,
  parseDioxinSheetRows,
  QcRange,
  SampleTeqSummary,
} from './teqMath';

const ND_MODE_OPTIONS: { id: NdMode; label: string; desc: string }[] = [
  { id: 'middle', label: '0.5 × DL（預設）', desc: '中間值法 (Middle Bound)' },
  { id: 'lower', label: '0（下限）', desc: '下限法 (Lower Bound)' },
  { id: 'upper', label: '1 × DL（上限）', desc: '上限法 (Upper Bound)' },
];

export const TeqCalculatorTool: React.FC = () => {
  const [records, setRecords] = useState<DioxinRawRecord[]>(() => createDemoDioxinRecords());
  const [ndMode, setNdMode] = useState<NdMode>('middle');
  const [qcRange, setQcRange] = useState<QcRange>({ min: 40, max: 130 });
  const [selectedSample, setSelectedSample] = useState<string>('S01');
  const [showTefTable, setShowTefTable] = useState<boolean>(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [isExportingPdf, setIsExportingPdf] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const reportRef = useRef<HTMLDivElement | null>(null);

  const summaries: SampleTeqSummary[] = useMemo(
    () => calculateTeqBatch(records, ndMode, qcRange),
    [records, ndMode, qcRange]
  );

  const activeSummary: SampleTeqSummary | null = useMemo(() => {
    if (summaries.length === 0) return null;
    return summaries.find(s => s.sample === selectedSample) ?? summaries[0];
  }, [summaries, selectedSample]);

  const totalQcAlerts = useMemo(
    () => summaries.reduce((acc, s) => acc + s.qcAlertCount, 0),
    [summaries]
  );

  const highestSample = useMemo(() => {
    if (summaries.length === 0) return null;
    return summaries.reduce((best, cur) => (cur.totalTeq > best.totalTeq ? cur : best), summaries[0]);
  }, [summaries]);

  const handleFileImport = (file: File) => {
    setUploadError(null);
    const reader = new FileReader();
    reader.onload = e => {
      try {
        const data = e.target?.result;
        if (!data) {
          setUploadError('無法讀取檔案內容。');
          return;
        }
        const workbook = XLSX.read(data, { type: 'array' });
        const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
        const rows: unknown[][] = XLSX.utils.sheet_to_json(firstSheet, { header: 1 });
        const parsed = parseDioxinSheetRows(rows);
        if (parsed.error) {
          setUploadError(parsed.error);
          return;
        }
        setRecords(parsed.records);
        setSelectedSample(parsed.records[0].sample);
      } catch {
        setUploadError('檔案解析失敗，請確認檔案為有效的 CSV 或 Excel 格式。');
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const handleLoadDemo = () => {
    setUploadError(null);
    const demo = createDemoDioxinRecords();
    setRecords(demo);
    setSelectedSample('S01');
  };

  const handleAddSample = () => {
    setUploadError(null);
    const existingNames = new Set(summaries.map(s => s.sample));
    let idx = summaries.length + 1;
    let candidate = `S${String(idx).padStart(2, '0')}`;
    while (existingNames.has(candidate)) {
      idx++;
      candidate = `S${String(idx).padStart(2, '0')}`;
    }
    const blank = createBlankSampleRecords(candidate);
    setRecords(prev => [...prev, ...blank]);
    setSelectedSample(candidate);
  };

  const handleClearAll = () => {
    setUploadError(null);
    setRecords([]);
  };

  const handleCellChange = (
    rowId: string,
    field: 'conc' | 'dl' | 'recovery',
    value: string
  ) => {
    setRecords(prev =>
      prev.map(item => (item.id === rowId ? { ...item, [field]: value } : item))
    );
  };

  const ndModeLabel =
    ND_MODE_OPTIONS.find(m => m.id === ndMode)?.label ?? '0.5 × DL';

  const handleExportExcel = () => {
    if (summaries.length === 0) return;
    const wb = XLSX.utils.book_new();

    const summarySheetRows = summaries.map(s => ({
      樣品編號: s.sample,
      有效項目數: s.validCount,
      ND筆數: s.ndCount,
      '總濃度 (pg/g)': Number(s.totalConc.toFixed(4)),
      '總 TEQ (pg TEQ/g)': Number(s.totalTeq.toFixed(6)),
      '13C回收率異常筆數': s.qcAlertCount,
      ND處理模式: ndModeLabel,
      'QC合格範圍(%)': `${qcRange.min}~${qcRange.max}`,
    }));
    const wsSummary = XLSX.utils.json_to_sheet(summarySheetRows);
    XLSX.utils.book_append_sheet(wb, wsSummary, '各樣品TEQ彙總');

    const detailSheetRows = summaries.flatMap(s =>
      s.rows.map(r => ({
        樣品編號: r.sample,
        同類物: r.normalizedCongener,
        類別: r.group ?? '-',
        '實測濃度 (pg/g)': r.conc,
        '偵測極限 DL (pg/g)': r.dl,
        '代入濃度 (pg/g)': r.cEff !== null ? Number(r.cEff.toFixed(4)) : '-',
        TEF: r.tef ?? '-',
        'TEQ (pg TEQ/g)': r.teq !== null ? Number(r.teq.toFixed(6)) : '-',
        '毒性貢獻 (%)': Number(r.contributionPct.toFixed(2)),
        '13C Recovery (%)': r.recovery || '-',
        QC狀態:
          r.qcStatus === 'ok'
            ? '合格'
            : r.qcStatus === 'low'
              ? '偏低異常'
              : r.qcStatus === 'high'
                ? '偏高異常'
                : '未填',
      }))
    );
    const wsDetail = XLSX.utils.json_to_sheet(detailSheetRows);
    XLSX.utils.book_append_sheet(wb, wsDetail, '計算明細總表');

    XLSX.writeFile(wb, `戴奧辛_TEQ計算報告_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const handleExportCsv = () => {
    if (summaries.length === 0) return;
    const detailRows = summaries.flatMap(s =>
      s.rows.map(r => ({
        Sample: r.sample,
        Congener: r.normalizedCongener,
        'Conc (pg/g)': r.conc,
        'DL (pg/g)': r.dl,
        'C_eff (pg/g)': r.cEff !== null ? r.cEff.toFixed(4) : '',
        TEF: r.tef ?? '',
        'TEQ (pg TEQ/g)': r.teq !== null ? r.teq.toFixed(6) : '',
        'Contribution (%)': r.contributionPct.toFixed(2),
        '13C Recovery (%)': r.recovery,
        'QC Status': r.qcStatus,
      }))
    );
    const ws = XLSX.utils.json_to_sheet(detailRows);
    const csv = XLSX.utils.sheet_to_csv(ws);
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `戴奧辛_TEQ明細_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportPdf = async () => {
    if (!reportRef.current || summaries.length === 0) return;
    setIsExportingPdf(true);
    try {
      const canvas = await html2canvas(reportRef.current, {
        scale: 2,
        backgroundColor: '#ffffff',
        useCORS: true,
      });
      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF({ orientation: 'p', unit: 'mm', format: 'a4' });
      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      const margin = 10;
      const imgWidth = pageWidth - margin * 2;
      const imgHeight = (canvas.height * imgWidth) / canvas.width;

      let heightLeft = imgHeight;
      let position = margin;

      pdf.addImage(imgData, 'PNG', margin, position, imgWidth, imgHeight);
      heightLeft -= pageHeight - margin * 2;

      while (heightLeft > 0) {
        position = heightLeft - imgHeight + margin;
        pdf.addPage();
        pdf.addImage(imgData, 'PNG', margin, position, imgWidth, imgHeight);
        heightLeft -= pageHeight - margin * 2;
      }

      pdf.save(`戴奧辛_TEQ分析報告_${new Date().toISOString().slice(0, 10)}.pdf`);
    } finally {
      setIsExportingPdf(false);
    }
  };

  const sampleChartData = useMemo(
    () =>
      summaries.map(s => ({
        sample: s.sample,
        totalTeq: Number(s.totalTeq.toFixed(6)),
        qcAlertCount: s.qcAlertCount,
      })),
    [summaries]
  );

  const contributionChartData = useMemo(() => {
    if (!activeSummary) return [];
    return [...activeSummary.rows]
      .filter(r => r.teq !== null && r.teq > 0)
      .sort((a, b) => (b.teq ?? 0) - (a.teq ?? 0))
      .slice(0, 10)
      .map(r => ({
        congener: r.normalizedCongener,
        teq: Number((r.teq ?? 0).toFixed(6)),
        pct: Number(r.contributionPct.toFixed(1)),
      }));
  }, [activeSummary]);

  return (
    <div className="space-y-6">
      {/* 標題與操作列 */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5 flex-wrap">
              <div className="w-10 h-10 rounded-xl bg-teal-50 border border-teal-200 flex items-center justify-center text-teal-600">
                <FlaskConical className="w-5 h-5" />
              </div>
              <h1 className="text-2xl font-bold text-slate-800">戴奧辛 TEQ 計算機</h1>
              <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-teal-100 text-teal-800">
                WHO 2005 TEF
              </span>
            </div>
            <p className="text-sm text-slate-600">
              支援 CSV／Excel 上傳與線上編輯，自動依 WHO 2005 毒性當量因子計算總 TEQ，並提供 ND 模式切換與 13C 回收率品管檢核。
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleLoadDemo}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-600 text-white text-sm font-medium hover:bg-teal-700 transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              載入範例 (dioxin_congeners)
            </button>
            <button
              type="button"
              onClick={handleAddSample}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-slate-700 text-sm font-medium hover:bg-slate-50 transition-colors"
            >
              <Plus className="w-4 h-4" />
              新增空白樣品
            </button>
            <button
              type="button"
              onClick={handleClearAll}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-rose-600 text-sm font-medium hover:bg-rose-50 transition-colors"
            >
              <Trash2 className="w-4 h-4" />
              清空資料
            </button>
          </div>
        </div>

        {/* 檔案上傳與計算參數設定 */}
        <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* 拖曳上傳區 */}
          <div
            onDragOver={e => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={e => {
              e.preventDefault();
              setIsDragging(false);
              const file = e.dataTransfer.files?.[0];
              if (file) handleFileImport(file);
            }}
            onClick={() => fileInputRef.current?.click()}
            className={`lg:col-span-5 border-2 border-dashed rounded-xl p-4 cursor-pointer transition-colors flex items-center gap-3 ${
              isDragging
                ? 'border-teal-500 bg-teal-50'
                : 'border-slate-300 hover:border-teal-400 hover:bg-slate-50'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.xlsx,.xls"
              className="hidden"
              onChange={e => {
                const file = e.target.files?.[0];
                if (file) handleFileImport(file);
                e.target.value = '';
              }}
            />
            <div className="w-10 h-10 rounded-lg bg-slate-100 flex items-center justify-center text-slate-600 shrink-0">
              <Upload className="w-5 h-5" />
            </div>
            <div className="text-sm">
              <p className="font-semibold text-slate-700">點擊或拖曳上傳 CSV／Excel 檔案</p>
              <p className="text-xs text-slate-500 mt-0.5">
                需含欄位：Sample、Congener、Conc (pg/g)、DL (pg/g)、13C Recovery (%)
              </p>
            </div>
          </div>

          {/* ND 模式切換 */}
          <div className="lg:col-span-4 bg-slate-50 rounded-xl border border-slate-200 p-3.5">
            <label className="block text-xs font-semibold text-slate-600 mb-2">
              ND（未檢出）濃度代入方式
            </label>
            <div className="grid grid-cols-3 gap-1.5">
              {ND_MODE_OPTIONS.map(opt => (
                <button
                  key={opt.id}
                  type="button"
                  title={opt.desc}
                  onClick={() => setNdMode(opt.id)}
                  className={`px-2 py-2 rounded-lg text-xs font-medium transition-all ${
                    ndMode === opt.id
                      ? 'bg-teal-600 text-white shadow-sm'
                      : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* 13C 回收率 QC 範圍 */}
          <div className="lg:col-span-3 bg-slate-50 rounded-xl border border-slate-200 p-3.5">
            <label className="block text-xs font-semibold text-slate-600 mb-2">
              13C 回收率合格範圍 (%)
            </label>
            <div className="flex items-center gap-2">
              <input
                type="number"
                value={qcRange.min}
                onChange={e =>
                  setQcRange(prev => ({ ...prev, min: Number(e.target.value) || 0 }))
                }
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
              <span className="text-slate-500 text-sm">～</span>
              <input
                type="number"
                value={qcRange.max}
                onChange={e =>
                  setQcRange(prev => ({ ...prev, max: Number(e.target.value) || 0 }))
                }
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>
          </div>
        </div>

        {uploadError && (
          <div className="mt-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{uploadError}</span>
          </div>
        )}

        {/* 內建 WHO 2005 TEF 對照表收合區 */}
        <div className="mt-4 border-t border-slate-100 pt-3 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setShowTefTable(v => !v)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-700 hover:text-teal-800"
          >
            {showTefTable ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            {showTefTable ? '收合' : '檢視'}內建 WHO 2005 TEF 標準對照表（17 種同類物）
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={summaries.length === 0}
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700 disabled:opacity-40"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              匯出 Excel (.xlsx)
            </button>
            <button
              type="button"
              disabled={summaries.length === 0}
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-700 text-white text-xs font-medium hover:bg-slate-800 disabled:opacity-40"
            >
              <Download className="w-3.5 h-3.5" />
              匯出 CSV
            </button>
            <button
              type="button"
              disabled={summaries.length === 0 || isExportingPdf}
              onClick={handleExportPdf}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-medium hover:bg-rose-700 disabled:opacity-40"
            >
              <FileText className="w-3.5 h-3.5" />
              {isExportingPdf ? '產生 PDF 中...' : '匯出 PDF 報告'}
            </button>
          </div>
        </div>

        {showTefTable && (
          <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-100 text-slate-600">
                <tr>
                  <th className="px-3 py-2">同類物 (Congener)</th>
                  <th className="px-3 py-2">類別</th>
                  <th className="px-3 py-2">WHO 2005 TEF</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {WHO_2005_TEF.map(entry => (
                  <tr key={entry.congener} className="hover:bg-slate-50">
                    <td className="px-3 py-1.5 font-mono text-slate-800">{entry.congener}</td>
                    <td className="px-3 py-1.5 text-slate-500">{entry.group}</td>
                    <td className="px-3 py-1.5 font-semibold text-teal-700">{entry.tef}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {summaries.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-slate-500">
          目前沒有資料，請點擊上方「載入範例」或上傳 CSV／Excel 檔案開始計算。
        </div>
      ) : (
        <>
          {/* 可匯出 PDF 的報告核心區 */}
          <div ref={reportRef} className="space-y-6">
            {/* 摘要指標卡 */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
                <p className="text-xs font-medium text-slate-500">分析樣品總數</p>
                <p className="text-2xl font-bold text-slate-800 mt-1">{summaries.length} 個</p>
                <p className="text-xs text-slate-500 mt-1">ND 模式：{ndModeLabel}</p>
              </div>
              <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
                <p className="text-xs font-medium text-slate-500">最高總毒性當量 (Total TEQ)</p>
                <p className="text-2xl font-bold text-teal-700 mt-1">
                  {highestSample ? `${formatTeqValue(highestSample.totalTeq)} pg TEQ/g` : '-'}
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  樣品編號：{highestSample?.sample ?? '-'}
                </p>
              </div>
              <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
                <p className="text-xs font-medium text-slate-500">13C 回收率品管異常</p>
                <p
                  className={`text-2xl font-bold mt-1 ${
                    totalQcAlerts > 0 ? 'text-amber-600' : 'text-emerald-600'
                  }`}
                >
                  {totalQcAlerts} 筆
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  合格區間：{qcRange.min}% ～ {qcRange.max}%
                </p>
              </div>
            </div>

            {/* 各樣品彙總表 + 比較長條圖 */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-base font-bold text-slate-800">各樣品總 TEQ 彙總表</h2>
                  <span className="text-xs text-slate-500">點選任一列可查看下方明細</span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-slate-50 text-slate-600 text-xs">
                      <tr>
                        <th className="px-3 py-2.5 rounded-l-lg">樣品</th>
                        <th className="px-3 py-2.5">ND 筆數</th>
                        <th className="px-3 py-2.5 text-right">總濃度 (pg/g)</th>
                        <th className="px-3 py-2.5 text-right">總 TEQ (pg TEQ/g)</th>
                        <th className="px-3 py-2.5 rounded-r-lg text-center">QC 狀態</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {summaries.map(s => {
                        const isSelected = activeSummary?.sample === s.sample;
                        return (
                          <tr
                            key={s.sample}
                            onClick={() => setSelectedSample(s.sample)}
                            className={`cursor-pointer transition-colors ${
                              isSelected ? 'bg-teal-50/80' : 'hover:bg-slate-50'
                            }`}
                          >
                            <td className="px-3 py-2.5 font-semibold text-slate-800">{s.sample}</td>
                            <td className="px-3 py-2.5 text-slate-600">
                              {s.ndCount} / {s.totalRows}
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono text-slate-700">
                              {formatTeqValue(s.totalConc, 3)}
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono font-bold text-teal-700">
                              {formatTeqValue(s.totalTeq, 4)}
                            </td>
                            <td className="px-3 py-2.5 text-center">
                              {s.qcAlertCount > 0 ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-800">
                                  <AlertTriangle className="w-3 h-3" />
                                  {s.qcAlertCount} 筆異常
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-100 text-emerald-800">
                                  <CheckCircle2 className="w-3 h-3" />
                                  合格
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col">
                <div className="flex items-center gap-2 mb-3">
                  <BarChart3 className="w-4 h-4 text-teal-600" />
                  <h2 className="text-base font-bold text-slate-800">各樣品 Total TEQ 比較圖</h2>
                </div>
                <div className="flex-1 min-h-[240px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={sampleChartData} margin={{ top: 10, right: 12, left: 0, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="sample" tick={{ fontSize: 12, fill: '#475569' }} />
                      <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                      <Tooltip
                        formatter={(value: unknown) => [`${value} pg TEQ/g`, 'Total TEQ']}
                        contentStyle={{ borderRadius: '0.75rem', borderColor: '#cbd5e1' }}
                      />
                      <Bar dataKey="totalTeq" radius={[6, 6, 0, 0]}>
                        {sampleChartData.map(entry => (
                          <Cell
                            key={entry.sample}
                            fill={entry.sample === activeSummary?.sample ? '#0f766e' : '#14b8a6'}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          </div>

          {/* 單一樣品 17 種同類物明細與毒性貢獻 */}
          {activeSummary && (
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-slate-800">
                    樣品 {activeSummary.sample} — 17 種同類物計算明細（可直接修改數值）
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    總 TEQ：<span className="font-semibold text-teal-700">{formatTeqValue(activeSummary.totalTeq, 4)} pg TEQ/g</span>
                    （可直接在表格中修改實測濃度、DL 或 13C 回收率）
                  </p>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {summaries.map(s => (
                    <button
                      key={s.sample}
                      type="button"
                      onClick={() => setSelectedSample(s.sample)}
                      className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors ${
                        s.sample === activeSummary.sample
                          ? 'bg-teal-600 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {s.sample}
                    </button>
                  ))}
                </div>
              </div>

              {/* 毒性貢獻排行圖 */}
              {contributionChartData.length > 0 && (
                <div className="bg-slate-50 rounded-xl border border-slate-200 p-4">
                  <p className="text-xs font-semibold text-slate-600 mb-2">
                    樣品 {activeSummary.sample} 主要毒性貢獻同類物（前 10 項 TEQ 排序）
                  </p>
                  <div className="h-56">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={contributionChartData}
                        layout="vertical"
                        margin={{ top: 4, right: 24, left: 40, bottom: 4 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis type="number" tick={{ fontSize: 11, fill: '#475569' }} />
                        <YAxis
                          type="category"
                          dataKey="congener"
                          width={125}
                          tick={{ fontSize: 11, fill: '#334155' }}
                        />
                        <Tooltip
                          formatter={(value: unknown, _name, item) => [
                            `${value} pg TEQ/g (${item?.payload?.pct ?? 0}%)`,
                            '個別 TEQ',
                          ]}
                          contentStyle={{ borderRadius: '0.75rem', borderColor: '#cbd5e1' }}
                        />
                        <Bar dataKey="teq" fill="#0d9488" radius={[0, 4, 4, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}

              {/* 明細表 */}
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-100 text-slate-600">
                    <tr>
                      <th className="px-2.5 py-2.5">同類物 (Congener)</th>
                      <th className="px-2.5 py-2.5">實測濃度 (pg/g)</th>
                      <th className="px-2.5 py-2.5">DL (pg/g)</th>
                      <th className="px-2.5 py-2.5 text-right">代入濃度</th>
                      <th className="px-2.5 py-2.5 text-right">TEF</th>
                      <th className="px-2.5 py-2.5 text-right">個別 TEQ</th>
                      <th className="px-2.5 py-2.5 text-right">貢獻 (%)</th>
                      <th className="px-2.5 py-2.5">13C 回收率 (%)</th>
                      <th className="px-2.5 py-2.5 text-center">QC 狀態</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {activeSummary.rows.map(row => (
                      <tr
                        key={row.id}
                        className={
                          row.errorMsg
                            ? 'bg-rose-50/70'
                            : row.qcStatus === 'low' || row.qcStatus === 'high'
                              ? 'bg-amber-50/60'
                              : 'hover:bg-slate-50'
                        }
                      >
                        <td className="px-2.5 py-2 font-mono text-slate-800 whitespace-nowrap">
                          {row.normalizedCongener}
                          {row.errorMsg && (
                            <p className="text-[11px] font-sans text-rose-600 mt-0.5">{row.errorMsg}</p>
                          )}
                        </td>
                        <td className="px-2.5 py-1.5">
                          <input
                            type="text"
                            value={row.conc}
                            onChange={e => handleCellChange(row.id, 'conc', e.target.value)}
                            className="w-24 px-2 py-1 rounded border border-slate-300 bg-white font-mono text-slate-800 focus:outline-none focus:ring-1 focus:ring-teal-500"
                          />
                        </td>
                        <td className="px-2.5 py-1.5">
                          <input
                            type="text"
                            value={row.dl}
                            onChange={e => handleCellChange(row.id, 'dl', e.target.value)}
                            className="w-20 px-2 py-1 rounded border border-slate-300 bg-white font-mono text-slate-800 focus:outline-none focus:ring-1 focus:ring-teal-500"
                          />
                        </td>
                        <td className="px-2.5 py-2 text-right font-mono text-slate-700">
                          {formatTeqValue(row.cEff, 4)}
                        </td>
                        <td className="px-2.5 py-2 text-right font-mono text-slate-600">
                          {row.tef ?? '-'}
                        </td>
                        <td className="px-2.5 py-2 text-right font-mono font-semibold text-teal-700">
                          {formatTeqValue(row.teq, 5)}
                        </td>
                        <td className="px-2.5 py-2 text-right font-mono text-slate-600">
                          {row.teq !== null ? `${row.contributionPct.toFixed(1)}%` : '-'}
                        </td>
                        <td className="px-2.5 py-1.5">
                          <input
                            type="text"
                            value={row.recovery}
                            onChange={e => handleCellChange(row.id, 'recovery', e.target.value)}
                            className="w-20 px-2 py-1 rounded border border-slate-300 bg-white font-mono text-slate-800 focus:outline-none focus:ring-1 focus:ring-teal-500"
                          />
                        </td>
                        <td className="px-2.5 py-2 text-center whitespace-nowrap">
                          {row.qcStatus === 'ok' && (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-medium">
                              合格
                            </span>
                          )}
                          {row.qcStatus === 'low' && (
                            <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-medium">
                              偏低 (&lt;{qcRange.min}%)
                            </span>
                          )}
                          {row.qcStatus === 'high' && (
                            <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 font-medium">
                              偏高 (&gt;{qcRange.max}%)
                            </span>
                          )}
                          {row.qcStatus === 'missing' && (
                            <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-500">
                              未填
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
