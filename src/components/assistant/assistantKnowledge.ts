export interface KnowledgeEntry {
  id: string;
  toolId: string; // 'all' or specific tool id
  keywords: string[];
  question: string;
  answer: string;
}

export const TOOL_DISPLAY_NAMES: Record<string, string> = {
  home: '工具箱首頁',
  units: '稀釋與單位換算器',
  'lc-ms-calibration': 'LC-MS 檢量線計算機',
  'batch-summary': '多批次檢驗數據彙整',
  teq: '戴奧辛 TEQ 計算機',
  qc: 'QC 管制圖',
  admin: '管理員帳號後台',
};

export const QUICK_PROMPTS_BY_TOOL: Record<string, string[]> = {
  home: [
    '工具箱有哪些功能？',
    '資料會上傳到伺服器嗎？',
    '怎麼匯入 Excel 資料？',
  ],
  teq: [
    'TEQ 是什麼意思？',
    'ND（未檢出）三種模式差在哪？',
    '13C 回收率異常怎麼看？',
    '需要上傳幾個檔案？',
  ],
  qc: [
    '警戒線與管制線怎麼算？',
    '連續 7 點同側代表什麼？',
    '怎麼手動設定上下限？',
    '支援哪些圖表與報表匯出？',
  ],
  units: [
    '支援哪些濃度單位？',
    '土壤含水率怎麼校正？',
    '水樣和固體樣品公式差在哪？',
  ],
  'lc-ms-calibration': [
    '什麼是 1/x 與 1/x² 加權？',
    'R² 與 %RE 合格標準是什麼？',
  ],
  'batch-summary': [
    '怎麼比對法規容許量？',
    '欄位名稱不一樣怎麼辦？',
  ],
};

export const KNOWLEDGE_BASE: KnowledgeEntry[] = [
  {
    id: 'home-overview',
    toolId: 'all',
    keywords: ['功能', '工具箱', '有哪些', '介紹', '怎麼用'],
    question: '工具箱有哪些功能？',
    answer:
      '目前工具箱提供 5 個實驗室專用工具：\n1. **稀釋與單位換算器**：水樣、土壤乾基與食品濃度自動換算。\n2. **LC-MS 檢量線計算機**：內標法、加權迴歸（1/x、1/x²）與 %RE 檢核。\n3. **多批次檢驗數據彙整**：對齊多週批次、比對法規容許量。\n4. **戴奧辛 TEQ 計算機**：依 WHO 2005 TEF 換算總毒性當量。\n5. **QC 管制圖**：繪製 Shewhart 管制圖並自動抓出超限與連續趨勢異常。',
  },
  {
    id: 'home-privacy',
    toolId: 'all',
    keywords: ['隱私', '上傳', '伺服器', '安全', '保密', '資料'],
    question: '資料會上傳到伺服器嗎？',
    answer:
      '不會！所有檢驗數據的計算、圖表繪製與 Excel/PDF 匯出，**100% 都在你自己的瀏覽器本機端完成**，實驗數據不會傳送到任何外部伺服器，只有登入帳號資訊會存在你自己的 Neon 資料庫。',
  },
  {
    id: 'home-excel',
    toolId: 'all',
    keywords: ['匯入', 'excel', 'csv', '上傳', '貼上'],
    question: '怎麼匯入 Excel 資料？',
    answer:
      '每個工具都支援直接拖曳或選取 `.csv`、`.xlsx`、`.xls` 檔案上傳；如果還沒有檔案，也可以先點工具上方的「**載入範例**」按鈕，直接用內建範例資料體驗看看！',
  },
  // 戴奧辛 TEQ 計算機
  {
    id: 'teq-meaning',
    toolId: 'teq',
    keywords: ['teq', 'tef', '毒性', '當量', '是什麼'],
    question: 'TEQ 是什麼意思？',
    answer:
      '**TEQ（總毒性當量）** 是把 17 種不同戴奧辛／呋喃同類物的實測濃度，各自乘上世界衛生組織 **WHO 2005 TEF（毒性倍率）** 後加總起來的指標，用來代表整個樣品的綜合毒性高低（單位：`pg TEQ/g`）。',
  },
  {
    id: 'teq-nd',
    toolId: 'teq',
    keywords: ['nd', '未檢出', 'dl', '偵測極限', '0.5', '下限', '上限'],
    question: 'ND（未檢出）三種模式差在哪？',
    answer:
      '當某項戴奧辛濃度低於儀器偵測極限（`DL`）標記為 `ND` 時，畫面上方提供三種代入方式一鍵切換：\n• **0.5 × DL（預設，中間值法）**：台灣環檢與實務最常使用，用偵測極限的一半代入。\n• **0（下限法）**：最保守，未檢出項目一律當作 0。\n• **1 × DL（上限法）**：最嚴格，未檢出項目直接用偵測極限代入。',
  },
  {
    id: 'teq-recovery',
    toolId: 'teq',
    keywords: ['13c', '回收率', '異常', '品管', 'qc', '40', '130'],
    question: '13C 回收率異常怎麼看？',
    answer:
      '系統預設 **40%～130%** 為合格範圍（你也可以在畫面上方自行修改上下限）。如果有同類物的 `13C Recovery (%)` 超出範圍，表格會自動亮黃燈或紅燈提醒，但不自動刪除該筆資料，方便你由專業判斷是否需要調整。',
  },
  {
    id: 'teq-files',
    toolId: 'teq',
    keywords: ['檔案', '幾個', 'who2005', '格式', '欄位'],
    question: '需要上傳幾個檔案？',
    answer:
      '只需要上傳 **1 個** 樣品檢驗數據檔（格式比照 `dioxin_congeners.csv`，需含 `Sample`、`Congener`、`Conc (pg/g)`、`DL (pg/g)`、`13C Recovery (%)`）。`WHO 2005 TEF` 17 種對照表已經內建在工具裡，不用另外上傳！',
  },
  // QC 管制圖
  {
    id: 'qc-limits',
    toolId: 'qc',
    keywords: ['警戒線', '管制線', 'sd', '標準差', '平均', '怎麼算', 'cl', 'uwl', 'ual'],
    question: '警戒線與管制線怎麼算？',
    answer:
      '在預設的「自動計算」模式下，系統會依篩選後的資料算出 **平均值（CL 中心線）** 與 **樣本標準差（SD）**：\n• **黃色警戒線（UWL / LWL）** = 平均值 ± 2 倍標準差\n• **紅色管制線（UAL / LAL）** = 平均值 ± 3 倍標準差\n超出黃線代表「警戒」，超出紅線代表「失控」。',
  },
  {
    id: 'qc-run7',
    toolId: 'qc',
    keywords: ['連續', '7點', '7 點', '同側', '6點', '趨勢', '飄移'],
    question: '連續 7 點同側代表什麼？',
    answer:
      '這是品管常見的 **系統偏移趨勢規則**：\n• **連續 7 點落在中心線同一側**：代表儀器或前處理可能出現系統性偏高或偏低。\n• **連續 6 點持續上升或下降**：代表數據正在穩定飄移。\n這兩種狀況都會在圖表上亮橘燈，並列入「異常事件清單」。',
  },
  {
    id: 'qc-manual',
    toolId: 'qc',
    keywords: ['手動', '固定', '上下限', '自訂'],
    question: '怎麼手動設定上下限？',
    answer:
      '點擊上方控制列的「**手動設定固定上下限**」按鈕，就會展開 5 個輸入框（`LAL`、`LWL`、`CL`、`UWL`、`UAL`），輸入你們實驗室規定的固定標準（例如 85%～115%）後，管制圖與異常判定會立刻更新！',
  },
  {
    id: 'qc-export',
    toolId: 'qc',
    keywords: ['匯出', '下載', 'png', 'pdf', 'excel', 'csv', '報表'],
    question: '支援哪些圖表與報表匯出？',
    answer:
      'QC 管制圖支援 4 種匯出：\n• **Excel (.xlsx)**：包含統計摘要、異常清單、完整明細三個分頁。\n• **CSV**：匯出含判定結果的明細表。\n• **圖表 PNG**：把管制圖存成高解析度圖片。\n• **PDF 報告**：一鍵產生含摘要、圖表與異常清單的報告。',
  },
  // 稀釋與單位換算器
  {
    id: 'units-list',
    toolId: 'units',
    keywords: ['單位', 'ug/l', 'mg/l', 'ppm', 'ppb', 'ng/ml'],
    question: '支援哪些濃度單位？',
    answer:
      '系統會自動辨識並正規化 `ug/L`、`µg/L`、`mg/L`、`ppm`、`ppb`、`ng/mL`（不分大小寫與空白），統一換算後再依樣品類型（水樣、土壤、食品）輸出法規報告單位。',
  },
  {
    id: 'units-moisture',
    toolId: 'units',
    keywords: ['含水率', '土壤', '乾基', '水分'],
    question: '土壤含水率怎麼校正？',
    answer:
      '土壤樣品會自動套用 **乾基校正公式**，把濕重換算成乾重（`W_dry = W × (1 - 含水率%)`），因此法規報告單位會是 `mg/kg`（乾基）。若原檔沒填含水率，系統預設為 `0%`，也可以直接在表格補填。',
  },
  {
    id: 'units-diff',
    toolId: 'units',
    keywords: ['水樣', '固體', '土壤', '食品', '公式', '差別'],
    question: '水樣和固體樣品公式差在哪？',
    answer:
      '• **水樣**：直接進樣或稀釋，只看 `上機濃度 × 稀釋倍數`，不需要定容體積與秤樣重，報告單位為 `µg/L`。\n• **土壤／食品（固體）**：會把上機濃度乘上 `定容體積 (mL)` 與 `稀釋倍數`，再除以 `樣品重 (g)`，報告單位為 `mg/kg`。',
  },
  // LC-MS 檢量線
  {
    id: 'lcms-weight',
    toolId: 'lc-ms-calibration',
    keywords: ['加權', '1/x', '1/x2', '迴歸', '內標'],
    question: '什麼是 1/x 與 1/x² 加權？',
    answer:
      '做微量分析時，高濃度點的誤差通常比低濃度大。使用 `1/x` 或 `1/x²` 加權最小平方法，可以讓低濃度標準點在畫檢量線時有更高的權重，避免低濃度樣品定量不準。',
  },
  {
    id: 'lcms-qc',
    toolId: 'lc-ms-calibration',
    keywords: ['r2', 'r²', '%re', '合格', '標準'],
    question: 'R² 與 %RE 合格標準是什麼？',
    answer:
      '一般檢量線線性相關係數 `R²` 建議達 `0.995` 以上；各標準點回算濃度的相對誤差 `%RE` 通常需落在 `±15%`（最低點可放寬至 `±20%`）以內。',
  },
  // 多批次彙整
  {
    id: 'merge-limits',
    toolId: 'batch-summary',
    keywords: ['容許量', '法規', '超標', '違規'],
    question: '怎麼比對法規容許量？',
    answer:
      '上傳多週檢驗批次檔後，再上傳或載入「法規容許量對照表」，系統就會自動比對每筆檢驗值是否超標，並產出「超過容許量清單」與「樣品檢出矩陣總表」。',
  },
  {
    id: 'merge-columns',
    toolId: 'batch-summary',
    keywords: ['欄位', '不一樣', '名稱', '對齊'],
    question: '欄位名稱不一樣怎麼辦？',
    answer:
      '這個工具內建異質欄位自動相容機制（例如不同週次的欄位大小寫或中英文略有差異），會自動對齊欄位並彙整成統一格式。',
  },
];

export function askLabAssistant(query: string, currentToolId: string | null): string {
  const q = query.trim().toLowerCase();
  if (!q) {
    return '請輸入你的問題，或直接點選上方的「一鍵快速提問」按鈕喔！';
  }

  const activeTool = currentToolId || 'home';
  let bestEntry: KnowledgeEntry | null = null;
  let bestScore = 0;

  for (const entry of KNOWLEDGE_BASE) {
    let score = 0;

    // 精準匹配問題本身
    if (entry.question.toLowerCase() === q) {
      score += 100;
    }

    for (const kw of entry.keywords) {
      if (q.includes(kw.toLowerCase())) {
        score += 10;
      }
    }

    if (score > 0 && entry.toolId === activeTool) {
      score += 15; // 目前所在工具優先加權
    }

    if (score > bestScore) {
      bestScore = score;
      bestEntry = entry;
    }
  }

  if (bestEntry && bestScore >= 10) {
    return bestEntry.answer;
  }

  const toolName = TOOL_DISPLAY_NAMES[activeTool] || '工具箱';
  return `我目前還在學習這個問題！你可以試試點選上方「${toolName}」的快速提問按鈕，或換個關鍵字（例如：TEQ、ND、回收率、警戒線、單位換算、匯出 Excel）問我喔！`;
}
