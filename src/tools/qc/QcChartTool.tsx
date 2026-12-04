import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { createDemoQcRecords, QcRawRecord } from './qcData';
import {
  EvaluatedQcPoint,
  evaluateQcSeries,
  LimitMode,
  ManualLimits,
  parseQcSheetRows,
  PointSeverity,
} from './qcMath';

const SEVERITY_COLOR: Record<PointSeverity, string> = {
  ok: '#0d9488',
  trend: '#f97316',
  warning: '#eab308',
  action: '#dc2626',
  invalid: '#94a3b8',
};

const SEVERITY_LABEL: Record<PointSeverity, string> = {
  ok: '正常',
  trend: '趨勢提醒',
  warning: '警戒',
  action: '失控',
  invalid: '無效數值',
};

interface CustomDotProps {
  cx?: number;
  cy?: number;
  payload?: EvaluatedQcPoint;
}

const QcCustomDot: React.FC<CustomDotProps> = ({ cx, cy, payload }) => {
  if (cx === undefined || cy === undefined || !payload || payload.value === null) {
    return null;
  }
  const isAlert = payload.severity !== 'ok';
  const fill = SEVERITY_COLOR[payload.severity];
  return (
    <circle
      cx={cx}
      cy={cy}
      r={isAlert ? 6 : 3.5}
      fill={fill}
      stroke="#ffffff"
      strokeWidth={isAlert ? 2 : 1.5}
    />
  );
};

export const QcChartTool: React.FC = () => {
  const [records, setRecords] = useState<QcRawRecord[]>(() => createDemoQcRecords());
  const [selectedQcSample, setSelectedQcSample] = useState<string>('ALL');
  const [selectedElement, setSelectedElement] = useState<string>('ALL');
  const [limitMode, setLimitMode] = useState<LimitMode>('auto');
  const [manualLimits, setManualLimits] = useState<ManualLimits>({
    cl: 100,
    lwl: 90,
    uwl: 110,
    lal: 85,
    ual: 115,
  });
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [isExportingPdf, setIsExportingPdf] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const chartContainerRef = useRef<HTMLDivElement | null>(null);
  const reportContainerRef = useRef<HTMLDivElement | null>(null);

  const qcSampleOptions = useMemo(
    () => Array.from(new Set(records.map(r => r.qcSample).filter(Boolean))),
    [records]
  );

  const elementOptions = useMemo(
    () => Array.from(new Set(records.map(r => r.element).filter(Boolean))),
    [records]
  );

  useEffect(() => {
    if (selectedQcSample !== 'ALL' && !qcSampleOptions.includes(selectedQcSample)) {
      setSelectedQcSample('ALL');
    }
  }, [qcSampleOptions, selectedQcSample]);

  useEffect(() => {
    if (selectedElement !== 'ALL' && !elementOptions.includes(selectedElement)) {
      setSelectedElement('ALL');
    }
  }, [elementOptions, selectedElement]);

  const filteredRecords = useMemo(
    () =>
      records.filter(r => {
        const matchSample = selectedQcSample === 'ALL' || r.qcSample === selectedQcSample;
        const matchEl = selectedElement === 'ALL' || r.element === selectedElement;
        return matchSample && matchEl;
      }),
    [records, selectedQcSample, selectedElement]
  );

  const { points, stats } = useMemo(
    () => evaluateQcSeries(filteredRecords, limitMode, manualLimits),
    [filteredRecords, limitMode, manualLimits]
  );

  const alertPoints = useMemo(() => points.filter(p => p.rules.length > 0), [points]);

  const chartData = useMemo(
    () =>
      points.filter(p => p.value !== null).map(p => ({
        ...p,
        recoveryNum: p.value!,
      })),
    [points]
  );

  const yDomain = useMemo((): [number, number] => {
    const vals = chartData.map(d => d.recoveryNum);
    const allBounds = [stats.lal, stats.ual, ...vals];
    if (allBounds.length === 0) return [80, 120];
    const minVal = Math.min(...allBounds);
    const maxVal = Math.max(...allBounds);
    const pad = Math.max((maxVal - minVal) * 0.12, 2);
    return [Number((minVal - pad).toFixed(1)), Number((maxVal + pad).toFixed(1))];
  }, [chartData, stats.lal, stats.ual]);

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
        const parsed = parseQcSheetRows(rows);
        if (parsed.error) {
          setUploadError(parsed.error);
          return;
        }
        setRecords(parsed.records);
        setSelectedQcSample('ALL');
        setSelectedElement('ALL');
      } catch {
        setUploadError('檔案解析失敗，請確認檔案為有效的 CSV 或 Excel 格式。');
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const handleLoadDemo = () => {
    setUploadError(null);
    setRecords(createDemoQcRecords());
    setSelectedQcSample('ALL');
    setSelectedElement('ALL');
  };

  const handleAddRow = () => {
    setUploadError(null);
    const lastDate = points.length > 0 ? points[points.length - 1].date : '2026-09-09';
    const nextDateObj = new Date(lastDate);
    let nextDate = new Date().toISOString().slice(0, 10);
    if (!Number.isNaN(nextDateObj.getTime())) {
      nextDateObj.setDate(nextDateObj.getDate() + 1);
      nextDate = nextDateObj.toISOString().slice(0, 10);
    }

    const newRow: QcRawRecord = {
      id: `qc-row-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      date: nextDate,
      qcSample: selectedQcSample !== 'ALL' ? selectedQcSample : qcSampleOptions[0] || 'LCS',
      element: selectedElement !== 'ALL' ? selectedElement : elementOptions[0] || 'Pb',
      recovery: '100.0',
    };
    setRecords(prev => [...prev, newRow]);
  };

  const handleClearAll = () => {
    setUploadError(null);
    setRecords([]);
  };

  const handleUpdateCell = (
    rowId: string,
    field: 'date' | 'qcSample' | 'element' | 'recovery',
    value: string
  ) => {
    setRecords(prev => prev.map(r => (r.id === rowId ? { ...r, [field]: value } : r)));
  };

  const handleDeleteRow = (rowId: string) => {
    setRecords(prev => prev.filter(r => r.id !== rowId));
  };

  const handleExportExcel = () => {
    if (points.length === 0) return;
    const wb = XLSX.utils.book_new();

    const summaryRows = [
      {
        品管類型篩選: selectedQcSample,
        元素篩選: selectedElement,
        管制線模式: limitMode === 'auto' ? '自動計算 (±2SD / ±3SD)' : '手動固定上下限',
        有效筆數: stats.count,
        平均值: Number(stats.mean.toFixed(3)),
        標準差_SD: Number(stats.sd.toFixed(3)),
        '變異係數_CV(%)': Number(stats.cvPct.toFixed(2)),
        '中心線_CL': Number(stats.cl.toFixed(2)),
        '警戒下限_LWL': Number(stats.lwl.toFixed(2)),
        '警戒上限_UWL': Number(stats.uwl.toFixed(2)),
        '管制下限_LAL': Number(stats.lal.toFixed(2)),
        '管制上限_UAL': Number(stats.ual.toFixed(2)),
        異常點總數: stats.alertCount,
      },
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summaryRows), '品管統計摘要');

    const alertRows = alertPoints.map(p => ({
      日期: p.date,
      品管類型: p.qcSample,
      元素: p.element,
      '回收率 (%)': p.recovery,
      嚴重度: SEVERITY_LABEL[p.severity],
      觸發規則: p.rules.map(r => r.label).join('；'),
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(alertRows), '異常事件清單');

    const detailRows = points.map(p => ({
      日期: p.date,
      品管類型: p.qcSample,
      元素: p.element,
      '回收率 (%)': p.recovery,
      判定狀態: SEVERITY_LABEL[p.severity],
      觸發規則: p.rules.map(r => r.label).join('；') || '-',
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(detailRows), '完整明細資料');

    XLSX.writeFile(wb, `QC_管制圖分析報告_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const handleExportCsv = () => {
    if (points.length === 0) return;
    const rows = points.map(p => ({
      Date: p.date,
      'QC Sample': p.qcSample,
      Element: p.element,
      'Recovery (%)': p.recovery,
      Status: SEVERITY_LABEL[p.severity],
      Alerts: p.rules.map(r => r.label).join('; '),
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const csv = XLSX.utils.sheet_to_csv(ws);
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `QC_管制圖明細_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadPng = async () => {
    if (!chartContainerRef.current || chartData.length === 0) return;
    const canvas = await html2canvas(chartContainerRef.current, {
      scale: 2,
      backgroundColor: '#ffffff',
      useCORS: true,
    });
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `QC_管制圖_${new Date().toISOString().slice(0, 10)}.png`;
    a.click();
  };

  const handleExportPdf = async () => {
    if (!reportContainerRef.current || points.length === 0) return;
    setIsExportingPdf(true);
    try {
      const canvas = await html2canvas(reportContainerRef.current, {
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

      pdf.save(`QC_管制圖分析報告_${new Date().toISOString().slice(0, 10)}.pdf`);
    } finally {
      setIsExportingPdf(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* 標題與操作列 */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5 flex-wrap">
              <div className="w-10 h-10 rounded-xl bg-teal-50 border border-teal-200 flex items-center justify-center text-teal-600">
                <Activity className="w-5 h-5" />
              </div>
              <h1 className="text-2xl font-bold text-slate-800">QC 管制圖</h1>
              <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-teal-100 text-teal-800">
                Shewhart Control Chart
              </span>
            </div>
            <p className="text-sm text-slate-600">
              自動繪製實驗室品管回收率走勢圖，計算平均值與標準差（±2 SD / ±3 SD），並偵測單點超限與連續飄移趨勢。
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleLoadDemo}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-600 text-white text-sm font-medium hover:bg-teal-700 transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              載入範例 (lcs_pb_recovery)
            </button>
            <button
              type="button"
              onClick={handleAddRow}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-slate-700 text-sm font-medium hover:bg-slate-50 transition-colors"
            >
              <Plus className="w-4 h-4" />
              新增一筆紀錄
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

        {/* 上傳、篩選與管制線設定 */}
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
            className={`lg:col-span-4 border-2 border-dashed rounded-xl p-4 cursor-pointer transition-colors flex items-center gap-3 ${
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
              <p className="font-semibold text-slate-700">點擊或拖曳上傳 CSV／Excel</p>
              <p className="text-xs text-slate-500 mt-0.5">
                需含欄位：Date、QC Sample、Element、Recovery (%)
              </p>
            </div>
          </div>

          {/* 篩選器 */}
          <div className="lg:col-span-4 bg-slate-50 rounded-xl border border-slate-200 p-3.5 grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                品管類型 (QC Sample)
              </label>
              <select
                value={selectedQcSample}
                onChange={e => setSelectedQcSample(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500"
              >
                <option value="ALL">全部類型</option>
                {qcSampleOptions.map(opt => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                檢驗元素 (Element)
              </label>
              <select
                value={selectedElement}
                onChange={e => setSelectedElement(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500"
              >
                <option value="ALL">全部元素</option>
                {elementOptions.map(opt => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* 管制線模式切換 */}
          <div className="lg:col-span-4 bg-slate-50 rounded-xl border border-slate-200 p-3.5">
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">
              中心線／警戒線／管制線計算方式
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setLimitMode('auto')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  limitMode === 'auto'
                    ? 'bg-teal-600 text-white shadow-sm'
                    : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                }`}
              >
                自動計算 (±2SD / ±3SD)
              </button>
              <button
                type="button"
                onClick={() => setLimitMode('manual')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  limitMode === 'manual'
                    ? 'bg-teal-600 text-white shadow-sm'
                    : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                }`}
              >
                手動設定固定上下限
              </button>
            </div>
          </div>
        </div>

        {/* 手動上下限輸入列 */}
        {limitMode === 'manual' && (
          <div className="mt-4 p-4 rounded-xl bg-teal-50/50 border border-teal-200 grid grid-cols-2 sm:grid-cols-5 gap-3">
            {[
              { key: 'lal', label: '管制下限 LAL (%)' },
              { key: 'lwl', label: '警戒下限 LWL (%)' },
              { key: 'cl', label: '中心線 CL (%)' },
              { key: 'uwl', label: '警戒上限 UWL (%)' },
              { key: 'ual', label: '管制上限 UAL (%)' },
            ].map(item => (
              <div key={item.key}>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {item.label}
                </label>
                <input
                  type="number"
                  step="0.1"
                  value={manualLimits[item.key as keyof ManualLimits]}
                  onChange={e =>
                    setManualLimits(prev => ({
                      ...prev,
                      [item.key]: Number(e.target.value),
                    }))
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>
            ))}
          </div>
        )}

        {uploadError && (
          <div className="mt-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{uploadError}</span>
          </div>
        )}

        {/* 匯出按鈕列 */}
        <div className="mt-4 border-t border-slate-100 pt-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-teal-600 inline-block" /> 正常
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-orange-500 inline-block" /> 連續趨勢異常
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-yellow-500 inline-block" /> 超出警戒線 (±2SD)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-red-600 inline-block" /> 超出管制線 (±3SD)
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={points.length === 0}
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700 disabled:opacity-40"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              匯出 Excel (.xlsx)
            </button>
            <button
              type="button"
              disabled={points.length === 0}
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-700 text-white text-xs font-medium hover:bg-slate-800 disabled:opacity-40"
            >
              <Download className="w-3.5 h-3.5" />
              匯出 CSV
            </button>
            <button
              type="button"
              disabled={chartData.length === 0}
              onClick={handleDownloadPng}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-medium hover:bg-indigo-700 disabled:opacity-40"
            >
              <ImageIcon className="w-3.5 h-3.5" />
              下載圖表 PNG
            </button>
            <button
              type="button"
              disabled={points.length === 0 || isExportingPdf}
              onClick={handleExportPdf}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-medium hover:bg-rose-700 disabled:opacity-40"
            >
              <FileText className="w-3.5 h-3.5" />
              {isExportingPdf ? '產生 PDF 中...' : '匯出 PDF 報告'}
            </button>
          </div>
        </div>
      </div>

      {points.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-slate-500">
          目前沒有資料，請點擊上方「載入範例」或上傳 CSV／Excel 檔案開始繪製管制圖。
        </div>
      ) : (
        <>
          {/* PDF 報告擷取區 */}
          <div ref={reportContainerRef} className="space-y-6">
            {/* 統計摘要卡 */}
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
              <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
                <p className="text-xs font-medium text-slate-500">有效樣本數 (n)</p>
                <p className="text-2xl font-bold text-slate-800 mt-1">{stats.count} 筆</p>
              </div>
              <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
                <p className="text-xs font-medium text-slate-500">平均值 (Mean)</p>
                <p className="text-2xl font-bold text-teal-700 mt-1">{stats.mean.toFixed(2)}%</p>
              </div>
              <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
                <p className="text-xs font-medium text-slate-500">標準差 (SD)</p>
                <p className="text-2xl font-bold text-slate-800 mt-1">{stats.sd.toFixed(2)}%</p>
              </div>
              <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
                <p className="text-xs font-medium text-slate-500">變異係數 (CV%)</p>
                <p className="text-2xl font-bold text-slate-800 mt-1">{stats.cvPct.toFixed(2)}%</p>
              </div>
              <div className="col-span-2 lg:col-span-1 bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
                <p className="text-xs font-medium text-slate-500">異常點總數</p>
                <p
                  className={`text-2xl font-bold mt-1 ${
                    stats.alertCount > 0 ? 'text-amber-600' : 'text-emerald-600'
                  }`}
                >
                  {stats.alertCount} 筆
                </p>
              </div>
            </div>

            {/* 管制圖 */}
            <div
              ref={chartContainerRef}
              className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3"
            >
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-slate-800">
                    Shewhart QC 品管管制圖
                  </h2>
                  <p className="text-xs text-slate-500">
                    CL: {stats.cl.toFixed(2)}% ｜ 警戒線 (UWL/LWL): {stats.lwl.toFixed(2)}% ～{' '}
                    {stats.uwl.toFixed(2)}% ｜ 管制線 (UAL/LAL): {stats.lal.toFixed(2)}% ～{' '}
                    {stats.ual.toFixed(2)}%
                  </p>
                </div>
              </div>

              <div className="h-80 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={chartData}
                    margin={{ top: 16, right: 36, left: 4, bottom: 12 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis
                      dataKey="date"
                      tick={{ fontSize: 11, fill: '#475569' }}
                      minTickGap={20}
                    />
                    <YAxis
                      domain={yDomain}
                      tick={{ fontSize: 11, fill: '#475569' }}
                      unit="%"
                    />
                    <Tooltip
                      content={({ active, payload }) => {
                        if (!active || !payload || payload.length === 0) return null;
                        const pt = payload[0].payload as EvaluatedQcPoint;
                        return (
                          <div className="bg-white border border-slate-200 rounded-xl shadow-md p-3 text-xs space-y-1">
                            <p className="font-bold text-slate-800">
                              {pt.date} ({pt.qcSample} / {pt.element})
                            </p>
                            <p className="text-teal-700 font-semibold">
                              回收率：{pt.value?.toFixed(2)}%
                            </p>
                            {pt.rules.length > 0 ? (
                              <ul className="text-rose-600 space-y-0.5 pt-1 border-t border-slate-100">
                                {pt.rules.map((r, i) => (
                                  <li key={i}>• {r.label}</li>
                                ))}
                              </ul>
                            ) : (
                              <p className="text-emerald-600">• 狀態正常</p>
                            )}
                          </div>
                        );
                      }}
                    />

                    {/* UAL / LAL 紅色管制線 */}
                    <ReferenceLine
                      y={stats.ual}
                      stroke="#dc2626"
                      strokeDasharray="5 5"
                      label={{ value: `UAL ${stats.ual.toFixed(1)}%`, position: 'right', fill: '#dc2626', fontSize: 10 }}
                    />
                    <ReferenceLine
                      y={stats.lal}
                      stroke="#dc2626"
                      strokeDasharray="5 5"
                      label={{ value: `LAL ${stats.lal.toFixed(1)}%`, position: 'right', fill: '#dc2626', fontSize: 10 }}
                    />

                    {/* UWL / LWL 黃色警戒線 */}
                    <ReferenceLine
                      y={stats.uwl}
                      stroke="#eab308"
                      strokeDasharray="4 4"
                      label={{ value: `UWL ${stats.uwl.toFixed(1)}%`, position: 'right', fill: '#ca8a04', fontSize: 10 }}
                    />
                    <ReferenceLine
                      y={stats.lwl}
                      stroke="#eab308"
                      strokeDasharray="4 4"
                      label={{ value: `LWL ${stats.lwl.toFixed(1)}%`, position: 'right', fill: '#ca8a04', fontSize: 10 }}
                    />

                    {/* CL 中心線 */}
                    <ReferenceLine
                      y={stats.cl}
                      stroke="#0f766e"
                      strokeWidth={1.5}
                      label={{ value: `CL ${stats.cl.toFixed(1)}%`, position: 'right', fill: '#0f766e', fontSize: 10 }}
                    />

                    <Line
                      type="monotone"
                      dataKey="recoveryNum"
                      stroke="#0d9488"
                      strokeWidth={2}
                      dot={<QcCustomDot />}
                      activeDot={{ r: 6 }}
                      isAnimationActive={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* 異常事件清單 */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
              <h2 className="text-base font-bold text-slate-800 mb-3">
                異常事件清單 ({alertPoints.length} 筆)
              </h2>
              {alertPoints.length === 0 ? (
                <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>所有檢驗點皆符合品管規則，未偵測到超限或連續飄移趨勢。</span>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 text-slate-600">
                      <tr>
                        <th className="px-3 py-2">日期</th>
                        <th className="px-3 py-2">品管類型 / 元素</th>
                        <th className="px-3 py-2 text-right">回收率 (%)</th>
                        <th className="px-3 py-2 text-center">嚴重度</th>
                        <th className="px-3 py-2">觸發品管規則說明</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {alertPoints.map(pt => (
                        <tr key={pt.id} className="hover:bg-slate-50">
                          <td className="px-3 py-2 font-mono text-slate-800">{pt.date}</td>
                          <td className="px-3 py-2 text-slate-700">
                            {pt.qcSample} / {pt.element}
                          </td>
                          <td className="px-3 py-2 text-right font-mono font-semibold text-slate-800">
                            {pt.value?.toFixed(2)}%
                          </td>
                          <td className="px-3 py-2 text-center">
                            <span
                              className={`px-2 py-0.5 rounded-full font-medium ${
                                pt.severity === 'action'
                                  ? 'bg-red-100 text-red-800'
                                  : pt.severity === 'warning'
                                    ? 'bg-yellow-100 text-yellow-800'
                                    : 'bg-orange-100 text-orange-800'
                              }`}
                            >
                              {SEVERITY_LABEL[pt.severity]}
                            </span>
                          </td>
                          <td className="px-3 py-2 text-slate-700">
                            {pt.rules.map(r => r.label).join('；')}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {/* 線上明細編輯表 */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <div>
                <h2 className="text-base font-bold text-slate-800">品管數據明細表（可直接修改或新增）</h2>
                <p className="text-xs text-slate-500">
                  修改任何數值後，上方統計指標、管制線與異常判定都會即時重算。
                </p>
              </div>
            </div>

            <div className="overflow-x-auto max-h-[420px] overflow-y-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-100 text-slate-600 sticky top-0">
                  <tr>
                    <th className="px-2.5 py-2.5">日期 (Date)</th>
                    <th className="px-2.5 py-2.5">品管類型 (QC Sample)</th>
                    <th className="px-2.5 py-2.5">元素 (Element)</th>
                    <th className="px-2.5 py-2.5">回收率 Recovery (%)</th>
                    <th className="px-2.5 py-2.5 text-center">判定狀態</th>
                    <th className="px-2.5 py-2.5 text-center">操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {points.map(pt => (
                    <tr
                      key={pt.id}
                      className={
                        pt.severity === 'action'
                          ? 'bg-red-50/60'
                          : pt.severity === 'warning'
                            ? 'bg-yellow-50/60'
                            : pt.severity === 'trend'
                              ? 'bg-orange-50/50'
                              : 'hover:bg-slate-50'
                      }
                    >
                      <td className="px-2.5 py-1.5">
                        <input
                          type="text"
                          value={pt.date}
                          onChange={e => handleUpdateCell(pt.id, 'date', e.target.value)}
                          className="w-28 px-2 py-1 rounded border border-slate-300 bg-white font-mono text-slate-800 focus:outline-none focus:ring-1 focus:ring-teal-500"
                        />
                      </td>
                      <td className="px-2.5 py-1.5">
                        <input
                          type="text"
                          value={pt.qcSample}
                          onChange={e => handleUpdateCell(pt.id, 'qcSample', e.target.value)}
                          className="w-24 px-2 py-1 rounded border border-slate-300 bg-white text-slate-800 focus:outline-none focus:ring-1 focus:ring-teal-500"
                        />
                      </td>
                      <td className="px-2.5 py-1.5">
                        <input
                          type="text"
                          value={pt.element}
                          onChange={e => handleUpdateCell(pt.id, 'element', e.target.value)}
                          className="w-20 px-2 py-1 rounded border border-slate-300 bg-white text-slate-800 focus:outline-none focus:ring-1 focus:ring-teal-500"
                        />
                      </td>
                      <td className="px-2.5 py-1.5">
                        <input
                          type="text"
                          value={pt.recovery}
                          onChange={e => handleUpdateCell(pt.id, 'recovery', e.target.value)}
                          className="w-24 px-2 py-1 rounded border border-slate-300 bg-white font-mono text-slate-800 focus:outline-none focus:ring-1 focus:ring-teal-500"
                        />
                      </td>
                      <td className="px-2.5 py-2 text-center whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded-full font-medium ${
                            pt.severity === 'ok'
                              ? 'bg-emerald-100 text-emerald-800'
                              : pt.severity === 'action'
                                ? 'bg-red-100 text-red-800'
                                : pt.severity === 'warning'
                                  ? 'bg-yellow-100 text-yellow-800'
                                  : pt.severity === 'trend'
                                    ? 'bg-orange-100 text-orange-800'
                                    : 'bg-slate-200 text-slate-600'
                          }`}
                        >
                          {SEVERITY_LABEL[pt.severity]}
                        </span>
                      </td>
                      <td className="px-2.5 py-2 text-center">
                        <button
                          type="button"
                          onClick={() => handleDeleteRow(pt.id)}
                          title="刪除此列"
                          className="text-slate-400 hover:text-rose-600 transition-colors"
                        >
                          <Trash2 className="w-4 h-4 inline" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
