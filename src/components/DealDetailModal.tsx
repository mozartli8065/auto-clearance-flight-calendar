import { useEffect } from 'react';
import {
  ArrowDownRight,
  Calendar,
  CalendarHeart,
  Clock,
  ExternalLink,
  Eye,
  EyeOff,
  Flame,
  Heart,
  Info,
  Luggage,
  Plane,
  Ticket,
  X,
} from 'lucide-react';
import { type AlertThresholds, type FlightDeal, REGION_META } from '../types/flight';
import {
  evaluateTargetDeal,
  formatDateTimeZh,
  formatDateWithWeekdayZh,
  formatTwd,
  getPriceDrop,
} from '../utils/flightHelpers';
import { analyzeDealHolidayOverlap } from '../utils/taiwanHolidays';

interface DealDetailModalProps {
  deal: FlightDeal | null;
  alertThresholds: AlertThresholds;
  isFavorite: boolean;
  isHidden: boolean;
  onClose: () => void;
  onToggleFavorite: (id: string) => void;
  onToggleHidden: (deal: FlightDeal) => void;
}

export function DealDetailModal({
  deal,
  alertThresholds,
  isFavorite,
  isHidden,
  onClose,
  onToggleFavorite,
  onToggleHidden,
}: DealDetailModalProps) {
  useEffect(() => {
    if (!deal) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [deal, onClose]);

  if (!deal) return null;

  const meta = REGION_META[deal.region];
  const target = evaluateTargetDeal(deal, alertThresholds);
  const drop = getPriceDrop(deal);
  const overlap = analyzeDealHolidayOverlap(deal.departDate, deal.returnDate, deal.days);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`${deal.destination} 機票詳情`}
    >
      <div
        className="animate-modal-in w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 頂部摘要區 */}
        <div className="relative border-b border-slate-100 bg-gradient-to-br from-slate-50 via-white to-sky-50/60 px-6 pb-5 pt-5">
          <button
            type="button"
            onClick={onClose}
            className="absolute right-4 top-4 rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            aria-label="關閉詳情視窗"
          >
            <X className="h-5 w-5" />
          </button>

          <div className="mb-2 flex flex-wrap items-center gap-1.5 pr-8">
            <span
              className={`rounded-md border px-2 py-0.5 text-xs font-semibold ${meta.badgeClass}`}
            >
              {meta.label}
            </span>
            {target.isTarget && (
              <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-800">
                <Flame className="h-3.5 w-3.5 fill-amber-400 text-amber-600" />
                低於神價門檻
              </span>
            )}
            {deal.isNew && (
              <span className="rounded-md bg-indigo-600 px-2 py-0.5 text-xs font-bold text-white">
                NEW 24h內新上架
              </span>
            )}
            {overlap.badgeText && (
              <span className="inline-flex items-center gap-1 rounded-md bg-rose-50 px-2 py-0.5 text-xs font-semibold text-rose-700 ring-1 ring-rose-200">
                <CalendarHeart className="h-3.5 w-3.5" />
                {overlap.badgeText}
              </span>
            )}
          </div>

          <h2 className="text-xl font-extrabold text-slate-900 sm:text-2xl">
            {deal.origin} → {deal.destination}
            {deal.days && (
              <span className="ml-2 text-base font-semibold text-slate-500">{deal.days} 天</span>
            )}
          </h2>

          {/* 價格區塊 */}
          <div className="mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="text-3xl font-extrabold tracking-tight text-slate-900 tabular-nums">
              {formatTwd(deal.price)}
            </span>
            {drop.hasDrop && deal.previousPrice && (
              <span className="inline-flex items-center gap-1 text-sm font-semibold text-emerald-600 tabular-nums">
                <span className="text-slate-400 line-through">
                  {formatTwd(deal.previousPrice)}
                </span>
                <ArrowDownRight className="h-4 w-4" />
                省下 {formatTwd(drop.dropAmount)}（-{drop.dropPercent}%）
              </span>
            )}
          </div>

          {target.thresholdPrice && (
            <p className="mt-1 text-xs text-slate-500 tabular-nums">
              {target.isTarget
                ? `符合個人${target.matchedBy === 'destination' ? '航點' : '區域'}門檻 ≤ ${formatTwd(target.thresholdPrice)}`
                : `個人${target.matchedBy === 'destination' ? '航點' : '區域'}門檻為 ${formatTwd(target.thresholdPrice)}`}
            </p>
          )}
        </div>

        {/* 資訊格線 */}
        <div className="space-y-4 px-6 py-5">
          <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
            <div className="flex items-start gap-2.5 rounded-xl bg-slate-50 p-3">
              <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
              <div>
                <div className="text-[11px] font-medium text-slate-500">出發 / 回程日期</div>
                <div className="font-semibold text-slate-900 tabular-nums">
                  {formatDateWithWeekdayZh(deal.departDate)}
                </div>
                {deal.returnDate && (
                  <div className="text-xs text-slate-600 tabular-nums">
                    回程：{formatDateWithWeekdayZh(deal.returnDate)}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-start gap-2.5 rounded-xl bg-slate-50 p-3">
              <Plane className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
              <div>
                <div className="text-[11px] font-medium text-slate-500">航空公司 / 時段</div>
                <div className="font-semibold text-slate-900">{deal.airline}</div>
                <div className="text-xs text-slate-600">{deal.flightTime ?? '依原網站公告為準'}</div>
              </div>
            </div>

            <div className="flex items-start gap-2.5 rounded-xl bg-slate-50 p-3">
              <Luggage className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
              <div>
                <div className="text-[11px] font-medium text-slate-500">行李資訊</div>
                <div className="font-semibold text-slate-900">
                  {deal.baggage ?? '請至原網站確認行李額度'}
                </div>
              </div>
            </div>

            <div className="flex items-start gap-2.5 rounded-xl bg-slate-50 p-3">
              <Ticket className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
              <div>
                <div className="text-[11px] font-medium text-slate-500">剩餘名額</div>
                <div className="font-semibold text-slate-900 tabular-nums">
                  {typeof deal.seats === 'number'
                    ? `剩餘 ${deal.seats} 席`
                    : '未標示（依即時庫存）'}
                </div>
              </div>
            </div>
          </div>

          {deal.note && (
            <div className="flex items-start gap-2 rounded-xl border border-sky-100 bg-sky-50/70 px-3.5 py-2.5 text-xs leading-relaxed text-sky-900">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
              <span>{deal.note}</span>
            </div>
          )}

          {/* 來源與追蹤時間 */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
            <span>來源：{deal.sourceName}</span>
            <span className="inline-flex items-center gap-1 tabular-nums">
              <Clock className="h-3.5 w-3.5" />
              首次發現 {formatDateTimeZh(deal.firstSeenAt)}
            </span>
          </div>
        </div>

        {/* 底部操作區 */}
        <div className="flex flex-col gap-2.5 border-t border-slate-100 bg-slate-50/80 px-6 py-4">
          <a
            href={deal.sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-sky-600 to-indigo-600 px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:from-sky-500 hover:to-indigo-500"
          >
            <span>前往 {deal.sourceName} 確認名額</span>
            <ExternalLink className="h-4 w-4" />
          </a>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onToggleFavorite(deal.id)}
              className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                isFavorite
                  ? 'border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Heart className={`h-4 w-4 ${isFavorite ? 'fill-rose-500 text-rose-500' : ''}`} />
              <span>{isFavorite ? '已收藏' : '加入收藏'}</span>
            </button>

            <button
              type="button"
              onClick={() => onToggleHidden(deal)}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
            >
              {isHidden ? (
                <>
                  <Eye className="h-4 w-4 text-sky-600" />
                  <span>取消隱藏</span>
                </>
              ) : (
                <>
                  <EyeOff className="h-4 w-4 text-slate-500" />
                  <span>隱藏此筆</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
