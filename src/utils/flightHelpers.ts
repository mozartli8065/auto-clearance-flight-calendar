import {
  type AlertThresholds,
  type FilterState,
  type FlightDeal,
  type SortOption,
} from '../types/flight';
import { analyzeDealHolidayOverlap, parseLocalDate } from './taiwanHolidays';

export const DEFAULT_ALERT_THRESHOLDS: AlertThresholds = {
  destinations: {
    東京: 8000,
    大阪: 8000,
    沖繩: 6000,
    札幌: 10500,
    福岡: 7500,
    首爾: 6500,
    釜山: 6000,
    曼谷: 7000,
    富國島: 8500,
    香港: 4500,
  },
  regions: {
    japan: 8500,
    korea: 6500,
    se_asia: 7000,
    hk_mo_cn: 5000,
    long_haul: 19500,
  },
};

export const INITIAL_FILTER_STATE: FilterState = {
  region: 'all',
  budgetPreset: 'all',
  customMaxPrice: '',
  daysFilter: 'all',
  sourceId: 'all',
  onlyTargetDeals: false,
  onlyNewOrDrop: false,
  onlyHolidayOrWeekend: false,
  onlyFavorites: false,
  showHidden: false,
  searchQuery: '',
};

export interface TargetEvaluation {
  isTarget: boolean;
  thresholdPrice?: number;
  matchedBy?: 'destination' | 'region';
}

export function evaluateTargetDeal(
  deal: FlightDeal,
  thresholds: AlertThresholds,
): TargetEvaluation {
  const destThreshold = thresholds.destinations[deal.destination];
  if (typeof destThreshold === 'number' && destThreshold > 0) {
    return {
      isTarget: deal.price <= destThreshold,
      thresholdPrice: destThreshold,
      matchedBy: 'destination',
    };
  }

  const regionThreshold = thresholds.regions[deal.region];
  if (typeof regionThreshold === 'number' && regionThreshold > 0) {
    return {
      isTarget: deal.price <= regionThreshold,
      thresholdPrice: regionThreshold,
      matchedBy: 'region',
    };
  }

  return { isTarget: false };
}

export interface PriceDropInfo {
  hasDrop: boolean;
  dropAmount: number;
  dropPercent: number;
}

export function getPriceDrop(deal: FlightDeal): PriceDropInfo {
  if (typeof deal.previousPrice === 'number' && deal.previousPrice > deal.price) {
    const dropAmount = deal.previousPrice - deal.price;
    const dropPercent = Math.round((dropAmount / deal.previousPrice) * 100);
    return { hasDrop: true, dropAmount, dropPercent };
  }
  return { hasDrop: false, dropAmount: 0, dropPercent: 0 };
}

export function getMaxBudgetFromFilter(filters: FilterState): number | null {
  switch (filters.budgetPreset) {
    case '6000':
      return 6000;
    case '8000':
      return 8000;
    case '10000':
      return 10000;
    case 'custom': {
      const parsed = Number(filters.customMaxPrice.replace(/[^0-9]/g, ''));
      return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
    }
    default:
      return null;
  }
}

export interface FilterPreferences {
  favoriteIds: Set<string>;
  hiddenIds: Set<string>;
  alertThresholds: AlertThresholds;
}

export function filterDeals(
  deals: FlightDeal[],
  filters: FilterState,
  prefs: FilterPreferences,
): FlightDeal[] {
  const maxBudget = getMaxBudgetFromFilter(filters);
  const query = filters.searchQuery.trim().toLowerCase();

  return deals.filter((deal) => {
    const isHidden = prefs.hiddenIds.has(deal.id);
    if (!filters.showHidden && isHidden) return false;

    if (filters.region !== 'all' && deal.region !== filters.region) return false;
    if (maxBudget !== null && deal.price > maxBudget) return false;
    if (filters.sourceId !== 'all' && deal.sourceId !== filters.sourceId) return false;

    if (filters.daysFilter !== 'all') {
      const d = deal.days;
      if (!d) return false;
      if (filters.daysFilter === 'short' && d > 4) return false;
      if (filters.daysFilter === 'medium' && (d < 5 || d > 6)) return false;
      if (filters.daysFilter === 'long' && d < 7) return false;
    }

    if (filters.onlyTargetDeals) {
      if (!evaluateTargetDeal(deal, prefs.alertThresholds).isTarget) return false;
    }

    if (filters.onlyNewOrDrop) {
      const { hasDrop } = getPriceDrop(deal);
      if (!deal.isNew && !hasDrop) return false;
    }

    if (filters.onlyHolidayOrWeekend) {
      const overlap = analyzeDealHolidayOverlap(deal.departDate, deal.returnDate, deal.days);
      if (!overlap.matchesHolidayOrWeekend) return false;
    }

    if (filters.onlyFavorites && !prefs.favoriteIds.has(deal.id)) return false;

    if (query.length > 0) {
      const haystack = [
        deal.destination,
        deal.airline,
        deal.origin,
        deal.sourceName,
        deal.note ?? '',
        deal.flightTime ?? '',
        deal.departDate,
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(query)) return false;
    }

    return true;
  });
}

export function sortDeals(deals: FlightDeal[], sortOption: SortOption): FlightDeal[] {
  const copy = [...deals];
  copy.sort((a, b) => {
    if (sortOption === 'price_asc') {
      if (a.price !== b.price) return a.price - b.price;
      return a.departDate.localeCompare(b.departDate);
    }
    if (sortOption === 'drop_desc') {
      const dropA = getPriceDrop(a).dropAmount;
      const dropB = getPriceDrop(b).dropAmount;
      if (dropB !== dropA) return dropB - dropA;
      if (a.price !== b.price) return a.price - b.price;
      return a.departDate.localeCompare(b.departDate);
    }
    // date_asc: 日期升冪，同日價格由低到高
    if (a.departDate !== b.departDate) {
      return a.departDate.localeCompare(b.departDate);
    }
    return a.price - b.price;
  });
  return copy;
}

export function countActiveFilters(filters: FilterState): number {
  let count = 0;
  if (filters.region !== 'all') count += 1;
  if (filters.budgetPreset !== 'all') count += 1;
  if (filters.daysFilter !== 'all') count += 1;
  if (filters.sourceId !== 'all') count += 1;
  if (filters.onlyTargetDeals) count += 1;
  if (filters.onlyNewOrDrop) count += 1;
  if (filters.onlyHolidayOrWeekend) count += 1;
  if (filters.onlyFavorites) count += 1;
  if (filters.showHidden) count += 1;
  if (filters.searchQuery.trim().length > 0) count += 1;
  return count;
}

export function formatTwd(amount: number): string {
  return `NT$ ${Math.round(amount).toLocaleString('zh-TW')}`;
}

export function formatShortTwd(amount: number): string {
  return `$${Math.round(amount).toLocaleString('zh-TW')}`;
}

const WEEKDAYS_ZH = ['日', '一', '二', '三', '四', '五', '六'] as const;

export function formatDateWithWeekdayZh(dateStr: string): string {
  const d = parseLocalDate(dateStr);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const wd = WEEKDAYS_ZH[d.getDay()];
  return `${y}/${m}/${day} (${wd})`;
}

export function formatShortDateWithWeekdayZh(dateStr: string): string {
  const d = parseLocalDate(dateStr);
  const m = d.getMonth() + 1;
  const day = d.getDate();
  const wd = WEEKDAYS_ZH[d.getDay()];
  return `${m}/${day} (${wd})`;
}

export function formatDateTimeZh(isoString?: string): string {
  if (!isoString) return '尚無紀錄';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return isoString;
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${y}/${m}/${day} ${hh}:${mm}`;
}

export function formatRelativeTimeZh(isoString: string, now: Date = new Date()): string {
  const target = new Date(isoString);
  if (Number.isNaN(target.getTime())) return '時間未知';
  const diffMs = now.getTime() - target.getTime();
  if (diffMs < 60_000) return '剛剛更新';
  const diffMin = Math.floor(diffMs / 60_000);
  if (diffMin < 60) return `${diffMin} 分鐘前更新`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours} 小時前更新`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) return `${diffDays} 天前更新`;
  return `${formatDateTimeZh(isoString)} 更新`;
}
