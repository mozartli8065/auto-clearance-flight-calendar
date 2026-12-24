import { useEffect, useMemo, useState } from 'react';
import {
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameMonth,
  isToday,
  startOfMonth,
  startOfWeek,
} from 'date-fns';
import { ArrowDownRight, CalendarRange, Flame, Heart, X } from 'lucide-react';
import {
  type AlertThresholds,
  type FlightDeal,
  REGION_META,
  type WeekStart,
} from '../types/flight';
import {
  evaluateTargetDeal,
  formatDateWithWeekdayZh,
  formatShortTwd,
  formatTwd,
  getPriceDrop,
} from '../utils/flightHelpers';
import { getTaiwanHoliday } from '../utils/taiwanHolidays';

interface CalendarGridProps {
  currentMonth: Date;
  weekStartsOn: WeekStart;
  deals: FlightDeal[];
  alertThresholds: AlertThresholds;
  favoriteIds: Set<string>;
  hiddenIds: Set<string>;
  onSelectDeal: (deal: FlightDeal) => void;
  onJumpToMonth: (yearMonth: string) => void;
}

const MAX_VISIBLE_PILLS = 4;

export function CalendarGrid({
  currentMonth,
  weekStartsOn,
  deals,
  alertThresholds,
  favoriteIds,
  hiddenIds,
  onSelectDeal,
  onJumpToMonth,
}: CalendarGridProps) {
  const [expandedDate, setExpandedDate] = useState<string | null>(null);

  useEffect(() => {
    if (!expandedDate) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExpandedDate(null);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [expandedDate]);

  const weekdayHeaders =
    weekStartsOn === 1
      ? ['週一', '週二', '週三', '週四', '週五', '週六', '週日']
      : ['週日', '週一', '週二', '週三', '週四', '週五', '週六'];

  const weekendIndices = weekStartsOn === 1 ? new Set([5, 6]) : new Set([0, 6]);

  const calendarDays = useMemo(() => {
    const monthStart = startOfMonth(currentMonth);
    const monthEnd = endOfMonth(currentMonth);
    const gridStart = startOfWeek(monthStart, { weekStartsOn });
    const gridEnd = endOfWeek(monthEnd, { weekStartsOn });
    return eachDayOfInterval({ start: gridStart, end: gridEnd });
  }, [currentMonth, weekStartsOn]);

  const dealsByDate = useMemo(() => {
    const map = new Map<string, FlightDeal[]>();
    for (const deal of deals) {
      const list = map.get(deal.departDate) ?? [];
      list.push(deal);
      map.set(deal.departDate, list);
    }
    for (const list of map.values()) {
      list.sort((a, b) => a.price - b.price);
    }
    return map;
  }, [deals]);

  const currentMonthKey = format(currentMonth, 'yyyy-MM');
  const currentMonthDealCount = useMemo(
    () => deals.filter((d) => d.departDate.startsWith(currentMonthKey)).length,
    [deals, currentMonthKey],
  );

  const otherMonthCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const d of deals) {
      const ym = d.departDate.slice(0, 7);
      if (ym !== currentMonthKey) {
        map.set(ym, (map.get(ym) ?? 0) + 1);
      }
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [deals, currentMonthKey]);

  const expandedDeals = expandedDate ? (dealsByDate.get(expandedDate) ?? []) : [];
  const expandedHoliday = expandedDate ? getTaiwanHoliday(expandedDate) : undefined;

  return (
    <div className="space-y-4">
      {currentMonthDealCount === 0 && (
        <div className="flex flex-col items-start justify-between gap-3 rounded-2xl border border-dashed border-slate-300 bg-white/80 px-5 py-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3 text-sm text-slate-600">
            <CalendarRange className="h-5 w-5 shrink-0 text-slate-400" />
            <span>
              <strong>
                {currentMonth.getFullYear()} 年 {currentMonth.getMonth() + 1} 月
              </strong>
              目前沒有符合條件的清倉機票。
            </span>
          </div>
          {otherMonthCounts.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {otherMonthCounts.map(([ym, count]) => {
                const [y, m] = ym.split('-');
                return (
                  <button
                    key={ym}
                    type="button"
                    onClick={() => onJumpToMonth(ym)}
                    className="rounded-full border border-sky-200 bg-sky-50 px-3 py-1 text-xs font-semibold text-sky-700 transition hover:bg-sky-100"
                  >
                    跳至 {y} 年 {Number(m)} 月 ({count} 筆)
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        {/* 星期標題列 */}
        <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50/90">
          {weekdayHeaders.map((label, idx) => (
            <div
              key={label}
              className={`py-2.5 text-center text-xs font-bold tracking-wide ${
                weekendIndices.has(idx) ? 'text-rose-600' : 'text-slate-600'
              }`}
            >
              {label}
            </div>
          ))}
        </div>

        {/* 日期格網 */}
        <div className="grid grid-cols-7 bg-slate-200/70 gap-px">
          {calendarDays.map((day, idx) => {
            const dateStr = format(day, 'yyyy-MM-dd');
            const inMonth = isSameMonth(day, currentMonth);
            const today = isToday(day);
            const isWeekend = weekendIndices.has(idx % 7);
            const holiday = getTaiwanHoliday(dateStr);
            const dayDeals = dealsByDate.get(dateStr) ?? [];
            const visibleDeals = dayDeals.slice(0, MAX_VISIBLE_PILLS);
            const overflowCount = dayDeals.length - visibleDeals.length;

            const cellBg = !inMonth
              ? 'bg-slate-50/75 text-slate-400'
              : holiday?.isNationalHoliday
                ? 'bg-rose-50/45'
                : isWeekend || holiday?.isLongWeekend
                  ? 'bg-slate-50/85'
                  : 'bg-white';

            return (
              <div
                key={dateStr}
                className={`flex min-h-[126px] flex-col p-1.5 transition-colors sm:min-h-[144px] sm:p-2 ${cellBg} ${
                  today ? 'ring-2 ring-inset ring-sky-500/70' : ''
                }`}
              >
                {/* 日期數字與台灣假日標籤 */}
                <div className="mb-1.5 flex items-start justify-between gap-1">
                  <span
                    className={`inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-xs font-bold tabular-nums ${
                      today
                        ? 'bg-sky-600 text-white shadow-xs'
                        : !inMonth
                          ? 'text-slate-400'
                          : holiday?.isNationalHoliday || isWeekend
                            ? 'text-rose-600'
                            : 'text-slate-700'
                    }`}
                  >
                    {day.getDate()}
                  </span>

                  {holiday && (
                    <span
                      title={holiday.name}
                      className={`truncate rounded px-1.5 py-0.5 text-[10px] font-semibold leading-tight ${
                        holiday.isNationalHoliday
                          ? 'bg-rose-100 text-rose-700'
                          : 'bg-amber-100/80 text-amber-800'
                      } ${!inMonth ? 'opacity-50' : ''}`}
                    >
                      {holiday.shortName}
                    </span>
                  )}
                </div>

                {/* 機票標籤列表 */}
                <div className="flex flex-1 flex-col gap-1">
                  {visibleDeals.map((deal) => {
                    const meta = REGION_META[deal.region];
                    const target = evaluateTargetDeal(deal, alertThresholds);
                    const drop = getPriceDrop(deal);
                    const isFav = favoriteIds.has(deal.id);
                    const isHidden = hiddenIds.has(deal.id);

                    return (
                      <button
                        key={deal.id}
                        type="button"
                        onClick={() => onSelectDeal(deal)}
                        className={`group flex w-full items-center justify-between gap-1 rounded-lg border px-1.5 py-1 text-left text-[11px] leading-tight transition focus:outline-none focus:ring-2 focus:ring-sky-400 ${
                          meta.pillClass
                        } ${
                          target.isTarget
                            ? 'ring-1 ring-amber-400 shadow-[0_0_0_1px_rgba(251,191,36,0.25)]'
                            : ''
                        } ${isHidden ? 'opacity-50 grayscale' : ''} ${!inMonth ? 'opacity-70' : ''}`}
                        title={`${deal.destination}・${deal.airline}${deal.days ? `・${deal.days}天` : ''}・${formatTwd(deal.price)}${
                          target.isTarget ? '（低於個人目標神價）' : ''
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-0.5 truncate">
                          {target.isTarget && (
                            <Flame className="h-3 w-3 shrink-0 fill-amber-400 text-amber-600" />
                          )}
                          {deal.isNew && (
                            <span className="shrink-0 rounded bg-indigo-600 px-1 py-0 text-[9px] font-bold tracking-tight text-white">
                              NEW
                            </span>
                          )}
                          {drop.hasDrop && !deal.isNew && (
                            <ArrowDownRight className="h-3 w-3 shrink-0 text-emerald-600" />
                          )}
                          {isFav && (
                            <Heart className="h-2.5 w-2.5 shrink-0 fill-rose-500 text-rose-500" />
                          )}
                          <span className="truncate font-semibold">{deal.destination}</span>
                        </span>
                        <span className="shrink-0 font-bold tabular-nums">
                          {formatShortTwd(deal.price)}
                        </span>
                      </button>
                    );
                  })}

                  {overflowCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setExpandedDate(dateStr)}
                      className="mt-auto w-full rounded-lg border border-dashed border-slate-300 bg-white/80 py-0.5 text-center text-[11px] font-semibold text-slate-600 transition hover:border-sky-400 hover:bg-sky-50 hover:text-sky-700"
                    >
                      +{overflowCount} 筆更多
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 當日全部機票展開彈窗 */}
      {expandedDate && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]"
          onClick={() => setExpandedDate(null)}
          role="dialog"
          aria-modal="true"
          aria-label={`${formatDateWithWeekdayZh(expandedDate)} 全部機票`}
        >
          <div
            className="animate-modal-in w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-slate-900 tabular-nums">
                    {formatDateWithWeekdayZh(expandedDate)}
                  </h3>
                  {expandedHoliday && (
                    <span className="rounded bg-rose-100 px-2 py-0.5 text-xs font-semibold text-rose-700">
                      {expandedHoliday.shortName}
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500">共 {expandedDeals.length} 筆出發清倉機票</p>
              </div>
              <button
                type="button"
                onClick={() => setExpandedDate(null)}
                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                aria-label="關閉當日清單"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="max-h-[60vh] space-y-2 overflow-y-auto p-4">
              {expandedDeals.map((deal) => {
                const meta = REGION_META[deal.region];
                const target = evaluateTargetDeal(deal, alertThresholds);
                const drop = getPriceDrop(deal);
                const isFav = favoriteIds.has(deal.id);

                return (
                  <button
                    key={deal.id}
                    type="button"
                    onClick={() => {
                      setExpandedDate(null);
                      onSelectDeal(deal);
                    }}
                    className={`flex w-full items-center justify-between gap-3 rounded-xl border p-3 text-left transition hover:shadow-xs ${
                      target.isTarget
                        ? 'border-amber-300 bg-amber-50/40 hover:bg-amber-50/80'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${meta.badgeClass}`}
                        >
                          {meta.shortLabel}
                        </span>
                        <span className="text-sm font-bold text-slate-900">{deal.destination}</span>
                        {deal.days && (
                          <span className="text-xs text-slate-500">{deal.days}天</span>
                        )}
                        {target.isTarget && (
                          <span className="inline-flex items-center gap-0.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                            <Flame className="h-3 w-3 text-amber-500" />
                            神價
                          </span>
                        )}
                        {deal.isNew && (
                          <span className="rounded bg-indigo-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                            NEW
                          </span>
                        )}
                        {isFav && <Heart className="h-3.5 w-3.5 fill-rose-500 text-rose-500" />}
                      </div>
                      <p className="truncate text-xs text-slate-500">
                        {deal.airline}・{deal.origin}・{deal.sourceName}
                      </p>
                    </div>

                    <div className="shrink-0 text-right">
                      <div className="text-sm font-bold text-slate-900 tabular-nums">
                        {formatTwd(deal.price)}
                      </div>
                      {drop.hasDrop && deal.previousPrice && (
                        <div className="text-[11px] text-emerald-600 tabular-nums">
                          <span className="mr-1 text-slate-400 line-through">
                            {formatShortTwd(deal.previousPrice)}
                          </span>
                          省{formatShortTwd(drop.dropAmount)}
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
