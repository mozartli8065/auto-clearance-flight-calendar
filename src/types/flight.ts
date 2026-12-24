export type FlightRegion =
  | 'japan' // 日本（藍色系）
  | 'korea' // 韓國（玫瑰紅/紫色系）
  | 'se_asia' // 東南亞（翠綠色系）
  | 'hk_mo_cn' // 港澳中（青色系）
  | 'long_haul' // 歐美紐澳（琥珀橘色系）
  | 'other'; // 其他（灰色系）

export interface FlightDeal {
  id: string; // 穩定雜湊鍵，如 sha1(sourceId + departDate + destination + airline + days)
  departDate: string; // 出發日期 YYYY-MM-DD（必要）
  returnDate?: string; // 回程日期 YYYY-MM-DD（選填）
  days?: number; // 天數，例如 5
  origin: string; // 出發地，預設 "桃園(TPE)"
  destination: string; // 目的地中文標準名，例如 "東京"、"大阪"、"札幌"、"曼谷"
  region: FlightRegion; // 區域分類
  airline: string; // 航空公司，例如 "酷航"、"虎航"、"星宇"、"長榮"
  price: number; // 含稅總價 (TWD)
  previousPrice?: number; // 前一次抓到的價格（若降價則顯示降幅）
  isNew: boolean; // 是否為 24 小時內新偵測到的機票
  seats?: number | null; // 剩餘名額，未標示為 null
  baggage?: string; // 行李資訊，例如 "含20kg托運"
  flightTime?: string; // 航班時段，例如 "早去晚回"、"午去晚回"
  sourceId: string; // 來源代碼，對應 sources.yaml，如 "lion_planned"
  sourceName: string; // 來源顯示名稱，如 "雄獅旅遊"、"易飛網"、"KKday"
  sourceUrl: string; // 該筆機票的原始商品頁或列表頁網址（必要）
  note?: string; // 補充備註（例如 "買一送一均價"、"含稅"）
  firstSeenAt: string; // 首次抓到的 ISO 時間
  updatedAt: string; // 最近一次確認存在的 ISO 時間
}

export interface SourceHealth {
  sourceId: string;
  sourceName: string;
  url: string;
  status: 'ok' | 'partial' | 'error';
  dealCount: number;
  lastSuccessAt?: string;
  lastRunAt: string;
  errorMessage?: string;
}

export interface FlightPayload {
  lastSyncedAt: string; // 全站最後自動同步時間 (ISO 8601)
  deals: FlightDeal[];
  sources: SourceHealth[]; // 各網站爬蟲健康狀態
}

// 前端檢視與個人化設定型別
export type ViewMode = 'calendar' | 'list';
export type WeekStart = 0 | 1; // 0 = 週日開始, 1 = 週一開始
export type SortOption = 'date_asc' | 'price_asc' | 'drop_desc';
export type BudgetPreset = 'all' | '6000' | '8000' | '10000' | 'custom';
export type DaysFilter = 'all' | 'short' | 'medium' | 'long';

export interface FilterState {
  region: FlightRegion | 'all';
  budgetPreset: BudgetPreset;
  customMaxPrice: string;
  daysFilter: DaysFilter;
  sourceId: string; // 'all' 或特定 sourceId
  onlyTargetDeals: boolean;
  onlyNewOrDrop: boolean;
  onlyHolidayOrWeekend: boolean;
  onlyFavorites: boolean;
  showHidden: boolean;
  searchQuery: string;
}

export interface AlertThresholds {
  destinations: Record<string, number>;
  regions: Partial<Record<FlightRegion, number>>;
}

export const REGION_ORDER: FlightRegion[] = [
  'japan',
  'korea',
  'se_asia',
  'hk_mo_cn',
  'long_haul',
  'other',
];

export interface RegionMeta {
  label: string;
  shortLabel: string;
  dotClass: string;
  pillClass: string;
  badgeClass: string;
  chipActiveClass: string;
}

export const REGION_META: Record<FlightRegion, RegionMeta> = {
  japan: {
    label: '日本',
    shortLabel: '日本',
    dotClass: 'bg-sky-500',
    pillClass: 'bg-sky-50 text-sky-900 border-sky-200 hover:bg-sky-100',
    badgeClass: 'bg-sky-100 text-sky-800 border-sky-200',
    chipActiveClass: 'bg-sky-600 text-white border-sky-600 shadow-xs',
  },
  korea: {
    label: '韓國',
    shortLabel: '韓國',
    dotClass: 'bg-rose-500',
    pillClass: 'bg-rose-50 text-rose-900 border-rose-200 hover:bg-rose-100',
    badgeClass: 'bg-rose-100 text-rose-800 border-rose-200',
    chipActiveClass: 'bg-rose-600 text-white border-rose-600 shadow-xs',
  },
  se_asia: {
    label: '東南亞',
    shortLabel: '東南亞',
    dotClass: 'bg-emerald-500',
    pillClass: 'bg-emerald-50 text-emerald-900 border-emerald-200 hover:bg-emerald-100',
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    chipActiveClass: 'bg-emerald-600 text-white border-emerald-600 shadow-xs',
  },
  hk_mo_cn: {
    label: '港澳中',
    shortLabel: '港澳中',
    dotClass: 'bg-cyan-500',
    pillClass: 'bg-cyan-50 text-cyan-900 border-cyan-200 hover:bg-cyan-100',
    badgeClass: 'bg-cyan-100 text-cyan-800 border-cyan-200',
    chipActiveClass: 'bg-cyan-600 text-white border-cyan-600 shadow-xs',
  },
  long_haul: {
    label: '歐美紐澳',
    shortLabel: '長程線',
    dotClass: 'bg-amber-500',
    pillClass: 'bg-amber-50 text-amber-900 border-amber-200 hover:bg-amber-100',
    badgeClass: 'bg-amber-100 text-amber-800 border-amber-200',
    chipActiveClass: 'bg-amber-600 text-white border-amber-600 shadow-xs',
  },
  other: {
    label: '其他',
    shortLabel: '其他',
    dotClass: 'bg-slate-500',
    pillClass: 'bg-slate-100 text-slate-800 border-slate-200 hover:bg-slate-200/80',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
    chipActiveClass: 'bg-slate-700 text-white border-slate-700 shadow-xs',
  },
};
