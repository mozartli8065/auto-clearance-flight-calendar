import { useEffect, useMemo, useState } from 'react';
import { Flame, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import {
  type AlertThresholds,
  type FlightDeal,
  type FlightRegion,
  REGION_META,
  REGION_ORDER,
} from '../types/flight';
import { DEFAULT_ALERT_THRESHOLDS, evaluateTargetDeal } from '../utils/flightHelpers';

interface AlertSettingsModalProps {
  open: boolean;
  thresholds: AlertThresholds;
  deals: FlightDeal[];
  onClose: () => void;
  onSave: (next: AlertThresholds) => void;
}

export function AlertSettingsModal({
  open,
  thresholds,
  deals,
  onClose,
  onSave,
}: AlertSettingsModalProps) {
  const [draft, setDraft] = useState<AlertThresholds>(() => structuredClone(thresholds));
  const [newCity, setNewCity] = useState('');
  const [newPrice, setNewPrice] = useState('');

  useEffect(() => {
    if (open) {
      setDraft(structuredClone(thresholds));
      setNewCity('');
      setNewPrice('');
    }
  }, [open, thresholds]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  const availableCities = useMemo(() => {
    const set = new Set<string>();
    for (const d of deals) {
      set.add(d.destination);
    }
    return Array.from(set).filter((city) => !(city in draft.destinations));
  }, [deals, draft.destinations]);

  const matchedCount = useMemo(
    () => deals.filter((d) => evaluateTargetDeal(d, draft).isTarget).length,
    [deals, draft],
  );

  if (!open) return null;

  const handleDestChange = (city: string, value: string) => {
    const num = Number(value);
    setDraft((prev) => ({
      ...prev,
      destinations: {
        ...prev.destinations,
        [city]: Number.isFinite(num) && num > 0 ? Math.round(num) : 0,
      },
    }));
  };

  const handleRemoveDest = (city: string) => {
    setDraft((prev) => {
      const nextDest = { ...prev.destinations };
      delete nextDest[city];
      return { ...prev, destinations: nextDest };
    });
  };

  const handleAddDest = () => {
    const city = newCity.trim();
    const price = Number(newPrice);
    if (!city || !Number.isFinite(price) || price <= 0) return;
    setDraft((prev) => ({
      ...prev,
      destinations: {
        ...prev.destinations,
        [city]: Math.round(price),
      },
    }));
    setNewCity('');
    setNewPrice('');
  };

  const handleRegionChange = (region: FlightRegion, value: string) => {
    const num = Number(value);
    setDraft((prev) => {
      const nextRegions = { ...prev.regions };
      if (Number.isFinite(num) && num > 0) {
        nextRegions[region] = Math.round(num);
      } else {
        delete nextRegions[region];
      }
      return { ...prev, regions: nextRegions };
    });
  };

  const handleSave = () => {
    const cleanedDest: Record<string, number> = {};
    for (const [city, price] of Object.entries(draft.destinations)) {
      if (city.trim() && Number.isFinite(price) && price > 0) {
        cleanedDest[city.trim()] = Math.round(price);
      }
    }
    onSave({
      destinations: cleanedDest,
      regions: { ...draft.regions },
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="個人目標神價門檻設定"
    >
      <div
        className="animate-modal-in flex max-h-[88vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-100 text-amber-600">
              <Flame className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">個人目標神價門檻</h2>
              <p className="text-xs text-slate-500">
                低於門檻的機票會自動高亮外框（儲存於本機瀏覽器）
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            aria-label="關閉設定視窗"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
          {/* 即時命中提示 */}
          <div className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-2.5 text-xs text-amber-900">
            <span className="font-medium">以目前設定試算，符合神價條件之機票：</span>
            <span className="text-sm font-extrabold text-amber-700 tabular-nums">
              {matchedCount} 筆
            </span>
          </div>

          {/* 航點門檻 */}
          <div className="space-y-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">指定航點門檻（優先套用）</h3>
              <p className="text-xs text-slate-500">例如「東京 ≤ 8,000」會覆蓋日本區的預設門檻。</p>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {Object.entries(draft.destinations).map(([city, price]) => (
                <div
                  key={city}
                  className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2"
                >
                  <span className="min-w-[48px] flex-1 truncate text-xs font-bold text-slate-800">
                    {city}
                  </span>
                  <span className="text-[11px] text-slate-400">≤</span>
                  <input
                    type="number"
                    min={500}
                    step={500}
                    value={price || ''}
                    onChange={(e) => handleDestChange(city, e.target.value)}
                    className="w-20 rounded-lg border border-slate-200 bg-white px-2 py-1 text-right text-xs font-semibold text-slate-900 outline-none tabular-nums focus:border-amber-400 focus:ring-2 focus:ring-amber-100"
                    aria-label={`${city}神價門檻`}
                  />
                  <button
                    type="button"
                    onClick={() => handleRemoveDest(city)}
                    className="rounded-lg p-1 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                    aria-label={`移除 ${city}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>

            {/* 新增航點 */}
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-dashed border-slate-300 p-3">
              <input
                type="text"
                value={newCity}
                onChange={(e) => setNewCity(e.target.value)}
                placeholder="新增航點（如：名古屋）"
                className="min-w-[140px] flex-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs outline-none focus:border-sky-400"
              />
              <input
                type="number"
                min={500}
                step={500}
                value={newPrice}
                onChange={(e) => setNewPrice(e.target.value)}
                placeholder="價格上限"
                className="w-28 rounded-lg border border-slate-200 px-3 py-1.5 text-xs outline-none tabular-nums focus:border-sky-400"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleAddDest();
                }}
              />
              <button
                type="button"
                onClick={handleAddDest}
                className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-700"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>新增</span>
              </button>
            </div>

            {availableCities.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-slate-400">快速帶入：</span>
                {availableCities.slice(0, 8).map((city) => (
                  <button
                    key={city}
                    type="button"
                    onClick={() => setNewCity(city)}
                    className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[11px] font-medium text-slate-600 transition hover:border-sky-300 hover:text-sky-700"
                  >
                    + {city}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* 區域預設門檻 */}
          <div className="space-y-3 border-t border-slate-100 pt-5">
            <div>
              <h3 className="text-sm font-bold text-slate-900">區域預設門檻（備援套用）</h3>
              <p className="text-xs text-slate-500">若該航點未單獨設定，則採用所屬區域門檻（留空代表不設上限）。</p>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {REGION_ORDER.map((regionKey) => {
                const meta = REGION_META[regionKey];
                return (
                  <div
                    key={regionKey}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2"
                  >
                    <span className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800">
                      <span className={`h-2.5 w-2.5 rounded-full ${meta.dotClass}`} />
                      {meta.label}
                    </span>
                    <div className="flex items-center gap-1">
                      <span className="text-[11px] text-slate-400">≤</span>
                      <input
                        type="number"
                        min={500}
                        step={500}
                        value={draft.regions[regionKey] ?? ''}
                        onChange={(e) => handleRegionChange(regionKey, e.target.value)}
                        placeholder="不限"
                        className="w-24 rounded-lg border border-slate-200 px-2 py-1 text-right text-xs font-semibold text-slate-900 outline-none tabular-nums focus:border-amber-400 focus:ring-2 focus:ring-amber-100"
                        aria-label={`${meta.label}預設門檻`}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-6 py-3.5">
          <button
            type="button"
            onClick={() => setDraft(structuredClone(DEFAULT_ALERT_THRESHOLDS))}
            className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-200/70 hover:text-slate-900"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>恢復預設值</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
            >
              取消
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-amber-600"
            >
              儲存設定
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
