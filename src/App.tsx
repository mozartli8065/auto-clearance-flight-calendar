import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { addMonths, startOfMonth, subMonths } from 'date-fns';
import { Flame, RotateCcw } from 'lucide-react';
import { AlertSettingsModal } from './components/AlertSettingsModal';
import { CalendarGrid } from './components/CalendarGrid';
import { DealDetailModal } from './components/DealDetailModal';
import { FilterBar } from './components/FilterBar';
import { HeaderBar } from './components/HeaderBar';
import { ListView } from './components/ListView';
import { SourceStatusDrawer } from './components/SourceStatusDrawer';
import { useUserPreferences } from './hooks/useUserPreferences';
import { type DataSourceMode, fetchFlightPayload } from './services/api';
import {
  type FilterState,
  type FlightDeal,
  type FlightPayload,
  type FlightRegion,
  REGION_ORDER,
  type ViewMode,
} from './types/flight';
import {
  evaluateTargetDeal,
  filterDeals,
  INITIAL_FILTER_STATE,
} from './utils/flightHelpers';
import { parseLocalDate } from './utils/taiwanHolidays';

interface ToastState {
  message: string;
  undoDealId?: string;
}

export default function App() {
  const [payload, setPayload] = useState<FlightPayload | null>(null);
  const [dataSourceMode, setDataSourceMode] = useState<DataSourceMode>('local_json');
  const [loading, setLoading] = useState(true);

  const [currentMonth, setCurrentMonth] = useState<Date>(() => startOfMonth(new Date()));
  const [viewMode, setViewMode] = useState<ViewMode>(() =>
    typeof window !== 'undefined' && window.innerWidth < 768 ? 'list' : 'calendar',
  );
  const [filters, setFilters] = useState<FilterState>(INITIAL_FILTER_STATE);

  const [selectedDeal, setSelectedDeal] = useState<FlightDeal | null>(null);
  const [statusDrawerOpen, setStatusDrawerOpen] = useState(false);
  const [alertModalOpen, setAlertModalOpen] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const {
    favoriteIds,
    hiddenIds,
    alertThresholds,
    weekStartsOn,
    toggleFavorite,
    hideDeal,
    unhideDeal,
    clearHidden,
    setAlertThresholds,
    setWeekStartsOn,
  } = useUserPreferences();

  const favoriteSet = useMemo(() => new Set(favoriteIds), [favoriteIds]);
  const hiddenSet = useMemo(() => new Set(hiddenIds), [hiddenIds]);

  const showToast = useCallback((next: ToastState) => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast(next);
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 4000);
  }, []);

  const loadData = useCallback(async (bustCache = false) => {
    const result = await fetchFlightPayload(bustCache);
    setPayload(result.payload);
    setDataSourceMode(result.source);
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        await loadData(false);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, [loadData]);

  const allDeals = payload?.deals ?? [];

  const updateFilters = useCallback((patch: Partial<FilterState>) => {
    setFilters((prev) => ({ ...prev, ...patch }));
  }, []);

  const resetFilters = useCallback(() => {
    setFilters(INITIAL_FILTER_STATE);
  }, []);

  const filteredDeals = useMemo(
    () =>
      filterDeals(allDeals, filters, {
        favoriteIds: favoriteSet,
        hiddenIds: hiddenSet,
        alertThresholds,
      }),
    [allDeals, filters, favoriteSet, hiddenSet, alertThresholds],
  );

  // 區域計數（以非區域條件篩選後的集合為基準，方便判斷切換區域有幾筆）
  const regionCounts = useMemo(() => {
    const baseFilters: FilterState = { ...filters, region: 'all' };
    const baseDeals = filterDeals(allDeals, baseFilters, {
      favoriteIds: favoriteSet,
      hiddenIds: hiddenSet,
      alertThresholds,
    });
    const counts: Record<FlightRegion | 'all', number> = {
      all: baseDeals.length,
      japan: 0,
      korea: 0,
      se_asia: 0,
      hk_mo_cn: 0,
      long_haul: 0,
      other: 0,
    };
    for (const deal of baseDeals) {
      if (REGION_ORDER.includes(deal.region)) {
        counts[deal.region] += 1;
      }
    }
    return counts;
  }, [allDeals, filters, favoriteSet, hiddenSet, alertThresholds]);

  const targetDealCount = useMemo(
    () => filteredDeals.filter((d) => evaluateTargetDeal(d, alertThresholds).isTarget).length,
    [filteredDeals, alertThresholds],
  );

  const lowestDeal = useMemo(() => {
    if (filteredDeals.length === 0) return null;
    let best = filteredDeals[0];
    for (let i = 1; i < filteredDeals.length; i += 1) {
      if (filteredDeals[i].price < best.price) best = filteredDeals[i];
    }
    return best;
  }, [filteredDeals]);

  const handleToggleHidden = useCallback(
    (deal: FlightDeal) => {
      if (hiddenSet.has(deal.id)) {
        unhideDeal(deal.id);
        showToast({ message: `已還原「${deal.destination}」機票` });
      } else {
        hideDeal(deal.id);
        setSelectedDeal(null);
        showToast({
          message: `已隱藏「${deal.destination}」(${deal.departDate})`,
          undoDealId: deal.id,
        });
      }
    },
    [hiddenSet, hideDeal, unhideDeal, showToast],
  );

  const handleJumpToMonth = useCallback((yearMonth: string) => {
    setCurrentMonth(startOfMonth(parseLocalDate(`${yearMonth}-01`)));
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50">
        <div className="h-[68px] border-b border-slate-200 bg-white" />
        <main className="mx-auto max-w-[1440px] space-y-4 px-4 py-5 lg:px-6">
          <div className="h-32 animate-pulse rounded-2xl bg-white shadow-xs" />
          <div className="grid grid-cols-7 gap-2">
            {Array.from({ length: 28 }).map((_, i) => (
              <div key={i} className="h-28 animate-pulse rounded-xl bg-white/80" />
            ))}
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <HeaderBar
        currentMonth={currentMonth}
        onPrevMonth={() => setCurrentMonth((m) => subMonths(m, 1))}
        onNextMonth={() => setCurrentMonth((m) => addMonths(m, 1))}
        onGoToday={() => setCurrentMonth(startOfMonth(new Date()))}
        viewMode={viewMode}
        onChangeViewMode={setViewMode}
        weekStartsOn={weekStartsOn}
        onToggleWeekStart={() => setWeekStartsOn(weekStartsOn === 1 ? 0 : 1)}
        lastSyncedAt={payload?.lastSyncedAt ?? new Date().toISOString()}
        sources={payload?.sources ?? []}
        onOpenStatusDrawer={() => setStatusDrawerOpen(true)}
        onOpenAlertSettings={() => setAlertModalOpen(true)}
      />

      <main className="mx-auto max-w-[1440px] space-y-4 px-4 py-4 lg:px-6 lg:py-5">
        <FilterBar
          filters={filters}
          onUpdateFilters={updateFilters}
          onResetFilters={resetFilters}
          sources={payload?.sources ?? []}
          regionCounts={regionCounts}
          filteredCount={filteredDeals.length}
          targetDealCount={targetDealCount}
          lowestDeal={lowestDeal}
          onSelectDeal={setSelectedDeal}
          favoriteCount={favoriteIds.length}
          hiddenCount={hiddenIds.length}
          onClearHidden={() => {
            clearHidden();
            showToast({ message: '已還原所有隱藏的機票' });
          }}
        />

        {viewMode === 'calendar' ? (
          <CalendarGrid
            currentMonth={currentMonth}
            weekStartsOn={weekStartsOn}
            deals={filteredDeals}
            alertThresholds={alertThresholds}
            favoriteIds={favoriteSet}
            hiddenIds={hiddenSet}
            onSelectDeal={setSelectedDeal}
            onJumpToMonth={handleJumpToMonth}
          />
        ) : (
          <ListView
            currentMonth={currentMonth}
            deals={filteredDeals}
            alertThresholds={alertThresholds}
            favoriteIds={favoriteSet}
            hiddenIds={hiddenSet}
            onToggleFavorite={toggleFavorite}
            onSelectDeal={setSelectedDeal}
          />
        )}

        {/* 圖例與提示列 */}
        <footer className="flex flex-wrap items-center justify-between gap-2 px-1 pb-6 pt-2 text-[11px] text-slate-500">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <Flame className="h-3.5 w-3.5 fill-amber-400 text-amber-600" />
              琥珀金框＝低於個人目標神價
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="rounded bg-indigo-600 px-1 py-0 text-[9px] font-bold text-white">
                NEW
              </span>
              24 小時內新偵測
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700">
                元旦
              </span>
              台灣國定假日／連假
            </span>
          </div>
          <span>價格為含稅參考價，實際名額與規定請以原旅行社網站即時顯示為準。</span>
        </footer>
      </main>

      <DealDetailModal
        deal={selectedDeal}
        alertThresholds={alertThresholds}
        isFavorite={selectedDeal ? favoriteSet.has(selectedDeal.id) : false}
        isHidden={selectedDeal ? hiddenSet.has(selectedDeal.id) : false}
        onClose={() => setSelectedDeal(null)}
        onToggleFavorite={toggleFavorite}
        onToggleHidden={handleToggleHidden}
      />

      <SourceStatusDrawer
        open={statusDrawerOpen}
        onClose={() => setStatusDrawerOpen(false)}
        lastSyncedAt={payload?.lastSyncedAt ?? new Date().toISOString()}
        dataSourceMode={dataSourceMode}
        totalDeals={allDeals.length}
        sources={payload?.sources ?? []}
        onRefreshData={() => loadData(true)}
      />

      <AlertSettingsModal
        open={alertModalOpen}
        thresholds={alertThresholds}
        deals={allDeals}
        onClose={() => setAlertModalOpen(false)}
        onSave={(next) => {
          setAlertThresholds(next);
          showToast({ message: '已儲存個人神價門檻設定' });
        }}
      />

      {/* Toast 提示（含復原隱藏） */}
      {toast && (
        <div
          className="animate-toast-in fixed bottom-5 left-1/2 z-[60] flex -translate-x-1/2 items-center gap-3 rounded-full bg-slate-900 px-4 py-2.5 text-xs font-medium text-white shadow-xl"
          role="status"
          aria-live="polite"
        >
          <span>{toast.message}</span>
          {toast.undoDealId && (
            <button
              type="button"
              onClick={() => {
                if (toast.undoDealId) {
                  unhideDeal(toast.undoDealId);
                }
                setToast(null);
              }}
              className="inline-flex items-center gap-1 rounded-full bg-sky-500 px-2.5 py-0.5 text-[11px] font-bold text-white transition hover:bg-sky-400"
            >
              <RotateCcw className="h-3 w-3" />
              復原
            </button>
          )}
        </div>
      )}
    </div>
  );
}
