import { useState } from 'react';
import {
  CalendarHeart,
  ChevronDown,
  ChevronUp,
  EyeOff,
  Flame,
  Heart,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import {
  type BudgetPreset,
  type DaysFilter,
  type FilterState,
  type FlightDeal,
  type FlightRegion,
  REGION_META,
  REGION_ORDER,
  type SourceHealth,
} from '../types/flight';
import { countActiveFilters, formatShortTwd } from '../utils/flightHelpers';

interface FilterBarProps {
  filters: FilterState;
  onUpdateFilters: (patch: Partial<FilterState>) => void;
  onResetFilters: () => void;
  sources: SourceHealth[];
  regionCounts: Record<FlightRegion | 'all', number>;
  filteredCount: number;
  targetDealCount: number;
  lowestDeal: FlightDeal | null;
  onSelectDeal: (deal: FlightDeal) => void;
  favoriteCount: number;
  hiddenCount: number;
  onClearHidden: () => void;
}

const BUDGET_PRESETS: Array<{ value: BudgetPreset; label: string }> = [
  { value: 'all', label: '不限' },
  { value: '6000', label: '6,000 以下' },
  { value: '8000', label: '8,000 以下' },
  { value: '10000', label: '10,000 以下' },
  { value: 'custom', label: '自訂' },
];

export function FilterBar({
  filters,
  onUpdateFilters,
  onResetFilters,
  sources,
  regionCounts,
  filteredCount,
  targetDealCount,
  lowestDeal,
  onSelectDeal,
  favoriteCount,
  hiddenCount,
  onClearHidden,
}: FilterBarProps) {
  const [mobileExpanded, setMobileExpanded] = useState(false);
  const activeCount = countActiveFilters(filters);

  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-xs sm:p-4">
      {/* 頂部精簡統計摘要 + 手機折疊開關 */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 sm:text-sm">
          <span>
            符合 <strong className="font-bold text-slate-900 tabular-nums">{filteredCount}</strong> 筆機票
          </span>
          {targetDealCount > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-700 ring-1 ring-amber-200/80">
              <Flame className="h-3 w-3 text-amber-500" />
              <span className="tabular-nums">{targetDealCount}</span> 筆神價
            </span>
          )}
          {lowestDeal && (
            <button
              type="button"
              onClick={() => onSelectDeal(lowestDeal)}
              className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-0.5 text-xs font-semibold text-sky-700 transition hover:bg-sky-100"
              title="點擊查看最低價機票詳情"
            >
              <span>目前最低</span>
              <span className="font-bold">{lowestDeal.destination}</span>
              <span className="font-bold tabular-nums">{formatShortTwd(lowestDeal.price)}</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          {activeCount > 0 && (
            <button
              type="button"
              onClick={onResetFilters}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
            >
              <RotateCcw className="h-3 w-3" />
              <span>重設 ({activeCount})</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setMobileExpanded((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 md:hidden"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>篩選條件</span>
            {activeCount > 0 && (
              <span className="rounded-full bg-sky-600 px-1.5 py-0 text-[10px] text-white tabular-nums">
                {activeCount}
              </span>
            )}
            {mobileExpanded ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* 篩選主區塊：桌機常駐，手機依開關展開 */}
      <div className={`${mobileExpanded ? 'mt-3 block' : 'hidden'} space-y-3 md:mt-3 md:block`}>
        {/* 第一列：區域 Chips */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => onUpdateFilters({ region: 'all' })}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition ${
              filters.region === 'all'
                ? 'border-slate-900 bg-slate-900 text-white shadow-xs'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <span>全部</span>
            <span
              className={`tabular-nums text-[11px] ${
                filters.region === 'all' ? 'text-slate-300' : 'text-slate-400'
              }`}
            >
              {regionCounts.all}
            </span>
          </button>

          {REGION_ORDER.map((regionKey) => {
            const meta = REGION_META[regionKey];
            const active = filters.region === regionKey;
            const count = regionCounts[regionKey] ?? 0;
            return (
              <button
                key={regionKey}
                type="button"
                onClick={() => onUpdateFilters({ region: regionKey })}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition ${
                  active
                    ? meta.chipActiveClass
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${active ? 'bg-white/90' : meta.dotClass}`}
                />
                <span>{meta.label}</span>
                <span
                  className={`tabular-nums text-[11px] ${
                    active ? 'text-white/80' : 'text-slate-400'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* 第二列：預算、天數、來源、關鍵字 */}
        <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
          {/* 預算上限 */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-0.5 text-xs font-medium text-slate-500">預算上限</span>
            {BUDGET_PRESETS.map((preset) => {
              const active = filters.budgetPreset === preset.value;
              return (
                <button
                  key={preset.value}
                  type="button"
                  onClick={() => onUpdateFilters({ budgetPreset: preset.value })}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                    active
                      ? 'border-sky-600 bg-sky-50 font-semibold text-sky-700'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
            {filters.budgetPreset === 'custom' && (
              <div className="inline-flex items-center rounded-lg border border-sky-300 bg-white px-2 py-0.5">
                <span className="mr-1 text-xs text-slate-400">NT$</span>
                <input
                  type="number"
                  min={1000}
                  step={500}
                  value={filters.customMaxPrice}
                  onChange={(e) => onUpdateFilters({ customMaxPrice: e.target.value })}
                  placeholder="例如 7500"
                  className="w-24 bg-transparent py-0.5 text-xs font-medium text-slate-800 outline-none tabular-nums"
                  aria-label="自訂最高預算（TWD）"
                />
              </div>
            )}
          </div>

          {/* 天數 + 來源 + 關鍵字搜尋 */}
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={filters.daysFilter}
              onChange={(e) => onUpdateFilters({ daysFilter: e.target.value as DaysFilter })}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 outline-none transition focus:border-sky-400 focus:ring-2 focus:ring-sky-100"
              aria-label="依旅遊天數篩選"
            >
              <option value="all">天數不限</option>
              <option value="short">3–4 天快閃</option>
              <option value="medium">5–6 天剛好</option>
              <option value="long">7 天以上長途</option>
            </select>

            <select
              value={filters.sourceId}
              onChange={(e) => onUpdateFilters({ sourceId: e.target.value })}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 outline-none transition focus:border-sky-400 focus:ring-2 focus:ring-sky-100"
              aria-label="依旅行社來源篩選"
            >
              <option value="all">全部來源</option>
              {sources.map((src) => (
                <option key={src.sourceId} value={src.sourceId}>
                  {src.sourceName}
                </option>
              ))}
            </select>

            <div className="relative flex-1 sm:w-52 sm:flex-initial">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={filters.searchQuery}
                onChange={(e) => onUpdateFilters({ searchQuery: e.target.value })}
                placeholder="搜尋城市、航空、備註…"
                className="w-full rounded-lg border border-slate-200 bg-slate-50/70 py-1.5 pl-8 pr-7 text-xs text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-sky-400 focus:bg-white focus:ring-2 focus:ring-sky-100"
                aria-label="關鍵字搜尋"
              />
              {filters.searchQuery && (
                <button
                  type="button"
                  onClick={() => onUpdateFilters({ searchQuery: '' })}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  aria-label="清除搜尋關鍵字"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* 第三列：快捷開關與隱藏管理 */}
        <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2.5">
          <button
            type="button"
            onClick={() => onUpdateFilters({ onlyTargetDeals: !filters.onlyTargetDeals })}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition ${
              filters.onlyTargetDeals
                ? 'border-amber-400 bg-amber-50 text-amber-800 ring-1 ring-amber-300'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Flame className={`h-3.5 w-3.5 ${filters.onlyTargetDeals ? 'text-amber-500' : 'text-slate-400'}`} />
            <span>僅看神價</span>
          </button>

          <button
            type="button"
            onClick={() => onUpdateFilters({ onlyNewOrDrop: !filters.onlyNewOrDrop })}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition ${
              filters.onlyNewOrDrop
                ? 'border-indigo-400 bg-indigo-50 text-indigo-800 ring-1 ring-indigo-300'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Sparkles className={`h-3.5 w-3.5 ${filters.onlyNewOrDrop ? 'text-indigo-500' : 'text-slate-400'}`} />
            <span>新上架 / 降價</span>
          </button>

          <button
            type="button"
            onClick={() => onUpdateFilters({ onlyHolidayOrWeekend: !filters.onlyHolidayOrWeekend })}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition ${
              filters.onlyHolidayOrWeekend
                ? 'border-emerald-400 bg-emerald-50 text-emerald-800 ring-1 ring-emerald-300'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            <CalendarHeart
              className={`h-3.5 w-3.5 ${filters.onlyHolidayOrWeekend ? 'text-emerald-600' : 'text-slate-400'}`}
            />
            <span>卡連假 / 週末</span>
          </button>

          <button
            type="button"
            onClick={() => onUpdateFilters({ onlyFavorites: !filters.onlyFavorites })}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition ${
              filters.onlyFavorites
                ? 'border-rose-400 bg-rose-50 text-rose-700 ring-1 ring-rose-300'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Heart
              className={`h-3.5 w-3.5 ${
                filters.onlyFavorites ? 'fill-rose-500 text-rose-500' : 'text-slate-400'
              }`}
            />
            <span>僅看收藏</span>
            {favoriteCount > 0 && <span className="tabular-nums">({favoriteCount})</span>}
          </button>

          {hiddenCount > 0 && (
            <div className="ml-auto flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onUpdateFilters({ showHidden: !filters.showHidden })}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition ${
                  filters.showHidden
                    ? 'border-slate-600 bg-slate-800 text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                }`}
              >
                <EyeOff className="h-3 w-3" />
                <span>{filters.showHidden ? '顯示中：含隱藏' : `已隱藏 ${hiddenCount} 筆`}</span>
              </button>
              <button
                type="button"
                onClick={onClearHidden}
                className="rounded-full px-2 py-1 text-xs font-medium text-sky-700 transition hover:bg-sky-50"
              >
                全部還原
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
