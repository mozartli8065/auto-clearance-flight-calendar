import { useMemo, useState } from 'react';
import { format } from 'date-fns';
import {
  ArrowDownRight,
  CalendarHeart,
  ChevronRight,
  Flame,
  Heart,
  Luggage,
  Plane,
  Ticket,
} from 'lucide-react';
import {
  type AlertThresholds,
  type FlightDeal,
  REGION_META,
  type SortOption,
} from '../types/flight';
import {
  evaluateTargetDeal,
  formatDateWithWeekdayZh,
  formatShortTwd,
  formatTwd,
  getPriceDrop,
  sortDeals,
} from '../utils/flightHelpers';
import { analyzeDealHolidayOverlap, getTaiwanHoliday } from '../utils/taiwanHolidays';

interface ListViewProps {
  currentMonth: Date;
  deals: FlightDeal[];
  alertThresholds: AlertThresholds;
  favoriteIds: Set<string>;
  hiddenIds: Set<string>;
  onToggleFavorite: (id: string) => void;
  onSelectDeal: (deal: FlightDeal) => void;
}

export function ListView({
  currentMonth,
  deals,
  alertThresholds,
  favoriteIds,
  hiddenIds,
  onToggleFavorite,
  onSelectDeal,
}: ListViewProps) {
  const [scope, setScope] = useState<'all' | 'month'>('all');
  const [sortOption, setSortOption] = useState<SortOption>('date_asc');

  const currentMonthKey = format(currentMonth, 'yyyy-MM');

  const displayedDeals = useMemo(() => {
    const scoped =
      scope === 'month'
        ? deals.filter((d) => d.departDate.startsWith(currentMonthKey))
        : deals;
    return sortDeals(scoped, sortOption);
  }, [deals, scope, currentMonthKey, sortOption]);

  const groupedByDate = useMemo(() => {
    if (sortOption !== 'date_asc') return null;
    const groups: Array<{ date: string; items: FlightDeal[] }> = [];
    for (const deal of displayedDeals) {
      const last = groups[groups.length - 1];
      if (last && last.date === deal.departDate) {
        last.items.push(deal);
      } else {
        groups.push({ date: deal.departDate, items: [deal] });
      }
    }
    return groups;
  }, [displayedDeals, sortOption]);

  const renderCard = (deal: FlightDeal) => {
    const meta = REGION_META[deal.region];
    const target = evaluateTargetDeal(deal, alertThresholds);
    const drop = getPriceDrop(deal);
    const overlap = analyzeDealHolidayOverlap(deal.departDate, deal.returnDate, deal.days);
    const isFav = favoriteIds.has(deal.id);
    const isHidden = hiddenIds.has(deal.id);

    return (
      <div
        key={deal.id}
        role="button"
        tabIndex={0}
        onClick={() => onSelectDeal(deal)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onSelectDeal(deal);
          }
        }}
        className={`group flex cursor-pointer flex-col gap-3 rounded-2xl border bg-white p-4 transition hover:shadow-md sm:flex-row sm:items-center sm:justify-between ${
          target.isTarget
            ? 'border-amber-300 ring-1 ring-amber-200/80 hover:border-amber-400'
            : 'border-slate-200 hover:border-sky-300'
        } ${isHidden ? 'opacity-55 grayscale' : ''}`}
      >
        <div className="min-w-0 flex-1 space-y-2">
          {/* 標籤列 */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${meta.badgeClass}`}
            >
              {meta.label}
            </span>
            {target.isTarget && (
              <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                <Flame className="h-3 w-3 fill-amber-400 text-amber-600" />
                神價
              </span>
            )}
            {deal.isNew && (
              <span className="rounded-md bg-indigo-600 px-2 py-0.5 text-[11px] font-bold text-white">
                NEW
              </span>
            )}
            {drop.hasDrop && (
              <span className="inline-flex items-center gap-0.5 rounded-md bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-700 tabular-nums">
                <ArrowDownRight className="h-3 w-3" />
                降 {drop.dropPercent}%
              </span>
            )}
            {overlap.badgeText && (
              <span className="inline-flex items-center gap-1 rounded-md bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-700 ring-1 ring-rose-200/70">
                <CalendarHeart className="h-3 w-3" />
                {overlap.badgeText}
              </span>
            )}
            {typeof deal.seats === 'number' && deal.seats <= 3 && (
              <span className="inline-flex items-center gap-1 rounded-md bg-orange-50 px-2 py-0.5 text-[11px] font-semibold text-orange-700 ring-1 ring-orange-200/70 tabular-nums">
                <Ticket className="h-3 w-3" />
                剩 {deal.seats} 席
              </span>
            )}
          </div>

          {/* 航線與主標題 */}
          <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
            <h4 className="text-base font-bold text-slate-900">
              {deal.destination}
              {deal.days && (
                <span className="ml-1.5 text-sm font-medium text-slate-500">{deal.days}日</span>
              )}
            </h4>
            {sortOption !== 'date_asc' && (
              <span className="text-xs font-semibold text-sky-700 tabular-nums">
                {formatDateWithWeekdayZh(deal.departDate)}
              </span>
            )}
            <span className="text-xs text-slate-500">
              {deal.origin} → {deal.destination}
            </span>
          </div>

          {/* 細節資訊 */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1">
              <Plane className="h-3.5 w-3.5 text-slate-400" />
              {deal.airline}
              {deal.flightTime ? `（${deal.flightTime}）` : ''}
            </span>
            {deal.baggage && (
              <span className="inline-flex items-center gap-1">
                <Luggage className="h-3.5 w-3.5 text-slate-400" />
                {deal.baggage}
              </span>
            )}
            <span className="text-slate-400">・</span>
            <span className="text-slate-500">{deal.sourceName}</span>
          </div>

          {deal.note && (
            <p className="text-xs text-slate-500 line-clamp-1">{deal.note}</p>
          )}
        </div>

        {/* 右側價格與操作 */}
        <div className="flex items-center justify-between gap-4 border-t border-slate-100 pt-2.5 sm:flex-col sm:items-end sm:border-t-0 sm:pt-0">
          <div className="text-left sm:text-right">
            <div className="text-lg font-extrabold tracking-tight text-slate-900 tabular-nums">
              {formatTwd(deal.price)}
            </div>
            {drop.hasDrop && deal.previousPrice ? (
              <div className="text-xs text-emerald-600 tabular-nums">
                <span className="mr-1.5 text-slate-400 line-through">
                  {formatShortTwd(deal.previousPrice)}
                </span>
                省 {formatShortTwd(drop.dropAmount)}
              </div>
            ) : (
              <div className="text-[11px] text-slate-400">含稅總價 / 人</div>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleFavorite(deal.id);
              }}
              className={`inline-flex h-8 w-8 items-center justify-center rounded-full border transition ${
                isFav
                  ? 'border-rose-200 bg-rose-50 text-rose-500'
                  : 'border-slate-200 bg-white text-slate-400 hover:border-rose-200 hover:text-rose-500'
              }`}
              aria-label={isFav ? '取消收藏' : '加入收藏'}
            >
              <Heart className={`h-4 w-4 ${isFav ? 'fill-rose-500' : ''}`} />
            </button>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-full text-slate-300 transition group-hover:bg-sky-50 group-hover:text-sky-600">
              <ChevronRight className="h-4 w-4" />
            </span>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* 清單工具列 */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200/80 bg-white px-4 py-2.5 shadow-xs">
        <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100/80 p-0.5">
          <button
            type="button"
            onClick={() => setScope('all')}
            className={`rounded-lg px-3 py-1 text-xs font-semibold transition ${
              scope === 'all'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            全部未來出發日
          </button>
          <button
            type="button"
            onClick={() => setScope('month')}
            className={`rounded-lg px-3 py-1 text-xs font-semibold transition ${
              scope === 'month'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            僅看 {currentMonth.getMonth() + 1} 月
          </button>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-500">排序</span>
          <select
            value={sortOption}
            onChange={(e) => setSortOption(e.target.value as SortOption)}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 outline-none focus:border-sky-400"
            aria-label="清單排序方式"
          >
            <option value="date_asc">依出發日</option>
            <option value="price_asc">價格由低到高</option>
            <option value="drop_desc">降價幅度最大</option>
          </select>
        </div>
      </div>

      {/* 清單內容 */}
      {displayedDeals.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
          <Plane className="mx-auto mb-3 h-8 w-8 text-slate-300" />
          <p className="text-sm font-semibold text-slate-700">目前條件下沒有找到清倉機票</p>
          <p className="mt-1 text-xs text-slate-500">試試放寬預算上限、切換「全部未來出發日」，或重設篩選條件。</p>
        </div>
      ) : groupedByDate ? (
        <div className="space-y-5">
          {groupedByDate.map((group) => {
            const holiday = getTaiwanHoliday(group.date);
            return (
              <div key={group.date} className="space-y-2.5">
                <div className="sticky top-[116px] z-10 flex items-center gap-2 bg-slate-50/95 py-1 backdrop-blur-xs lg:top-[72px]">
                  <span className="text-sm font-bold text-slate-800 tabular-nums">
                    {formatDateWithWeekdayZh(group.date)}
                  </span>
                  {holiday && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        holiday.isNationalHoliday
                          ? 'bg-rose-100 text-rose-700'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {holiday.name}
                    </span>
                  )}
                  <span className="text-xs text-slate-400 tabular-nums">
                    {group.items.length} 筆
                  </span>
                </div>
                <div className="space-y-2.5">{group.items.map(renderCard)}</div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="space-y-2.5">{displayedDeals.map(renderCard)}</div>
      )}
    </div>
  );
}
