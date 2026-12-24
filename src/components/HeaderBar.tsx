import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  List,
  Plane,
  Settings,
} from 'lucide-react';
import type { SourceHealth, ViewMode, WeekStart } from '../types/flight';
import { formatRelativeTimeZh } from '../utils/flightHelpers';

interface HeaderBarProps {
  currentMonth: Date;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  onGoToday: () => void;
  viewMode: ViewMode;
  onChangeViewMode: (mode: ViewMode) => void;
  weekStartsOn: WeekStart;
  onToggleWeekStart: () => void;
  lastSyncedAt: string;
  sources: SourceHealth[];
  onOpenStatusDrawer: () => void;
  onOpenAlertSettings: () => void;
}

export function HeaderBar({
  currentMonth,
  onPrevMonth,
  onNextMonth,
  onGoToday,
  viewMode,
  onChangeViewMode,
  weekStartsOn,
  onToggleWeekStart,
  lastSyncedAt,
  sources,
  onOpenStatusDrawer,
  onOpenAlertSettings,
}: HeaderBarProps) {
  const year = currentMonth.getFullYear();
  const month = currentMonth.getMonth() + 1;

  const hasError = sources.some((s) => s.status === 'error');
  const hasPartial = sources.some((s) => s.status === 'partial');
  const okCount = sources.filter((s) => s.status === 'ok').length;

  const statusTone = hasError
    ? {
        pill: 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100',
        dot: 'bg-rose-500',
        label: '來源異常',
      }
    : hasPartial
      ? {
          pill: 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100',
          dot: 'bg-amber-500',
          label: `${okCount}/${sources.length} 正常`,
        }
      : {
          pill: 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100',
          dot: 'bg-emerald-500',
          label: '來源正常',
        };

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1440px] flex-col gap-3 px-4 py-3 lg:flex-row lg:items-center lg:justify-between lg:px-6">
        {/* 左側品牌與標題 */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-indigo-600 text-white shadow-sm shadow-sky-200">
              <Plane className="h-5 w-5 -rotate-12" />
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight text-slate-900 sm:text-lg">
                清倉機票日曆看板
              </h1>
              <p className="hidden text-xs text-slate-500 sm:block">
                台灣旅行社計畫機票・連假標示・神價追蹤
              </p>
            </div>
          </div>

          {/* 手機版右上快速操作 */}
          <div className="flex items-center gap-1.5 lg:hidden">
            <button
              type="button"
              onClick={onOpenStatusDrawer}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-xs font-medium transition ${statusTone.pill}`}
              aria-label="查看來源爬蟲狀態"
            >
              <span className={`h-2 w-2 rounded-full ${statusTone.dot}`} />
              <span>{statusTone.label}</span>
            </button>
            <button
              type="button"
              onClick={onOpenAlertSettings}
              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
              aria-label="設定神價門檻"
              title="設定神價門檻"
            >
              <Settings className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* 中間月份導覽與檢視切換 */}
        <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-center lg:gap-3">
          <div className="flex items-center rounded-xl border border-slate-200 bg-slate-50/70 p-0.5 shadow-xs">
            <button
              type="button"
              onClick={onPrevMonth}
              className="inline-flex items-center gap-0.5 rounded-lg px-2 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-white hover:text-slate-900 sm:px-2.5"
              aria-label="上個月"
            >
              <ChevronLeft className="h-4 w-4" />
              <span className="hidden sm:inline">上個月</span>
            </button>

            <span className="min-w-[116px] px-2 text-center text-sm font-bold text-slate-900 tabular-nums sm:min-w-[132px] sm:text-base">
              {year} 年 {month} 月
            </span>

            <button
              type="button"
              onClick={onNextMonth}
              className="inline-flex items-center gap-0.5 rounded-lg px-2 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-white hover:text-slate-900 sm:px-2.5"
              aria-label="下個月"
            >
              <span className="hidden sm:inline">下個月</span>
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={onGoToday}
            className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-sky-300 hover:bg-sky-50 hover:text-sky-700"
          >
            今天
          </button>

          <div className="flex items-center gap-2">
            {/* 月曆 / 清單切換 */}
            <div
              className="inline-flex rounded-xl border border-slate-200 bg-slate-100/80 p-0.5"
              role="group"
              aria-label="切換檢視模式"
            >
              <button
                type="button"
                onClick={() => onChangeViewMode('calendar')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                  viewMode === 'calendar'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <CalendarDays className="h-3.5 w-3.5" />
                <span>月曆</span>
              </button>
              <button
                type="button"
                onClick={() => onChangeViewMode('list')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                  viewMode === 'list'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <List className="h-3.5 w-3.5" />
                <span>清單</span>
              </button>
            </div>

            {viewMode === 'calendar' && (
              <button
                type="button"
                onClick={onToggleWeekStart}
                className="hidden rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900 sm:inline-flex"
                title="切換月曆每週起始日"
              >
                {weekStartsOn === 1 ? '週一起' : '週日起'}
              </button>
            )}
          </div>
        </div>

        {/* 桌機版右側狀態與設定 */}
        <div className="hidden items-center gap-2 lg:flex">
          <button
            type="button"
            onClick={onOpenStatusDrawer}
            className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition ${statusTone.pill}`}
            title="點擊查看各旅行社爬蟲健康狀態與手動同步"
          >
            <span className="relative flex h-2 w-2">
              <span
                className={`absolute inline-flex h-full w-full rounded-full opacity-60 ${statusTone.dot} ${hasError ? 'animate-ping' : ''}`}
              />
              <span className={`relative inline-flex h-2 w-2 rounded-full ${statusTone.dot}`} />
            </span>
            <span>{formatRelativeTimeZh(lastSyncedAt)}</span>
            <span className="text-[11px] opacity-75">({statusTone.label})</span>
          </button>

          <button
            type="button"
            onClick={onOpenAlertSettings}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-amber-300 hover:bg-amber-50 hover:text-amber-800"
          >
            <Settings className="h-3.5 w-3.5" />
            <span>神價門檻</span>
          </button>
        </div>
      </div>
    </header>
  );
}
