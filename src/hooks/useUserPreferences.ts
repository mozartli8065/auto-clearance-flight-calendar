import { useCallback, useEffect, useState } from 'react';
import type { AlertThresholds, WeekStart } from '../types/flight';
import { DEFAULT_ALERT_THRESHOLDS } from '../utils/flightHelpers';

const STORAGE_KEYS = {
  favorites: 'acfc_favorites_v1',
  hidden: 'acfc_hidden_v1',
  thresholds: 'acfc_alert_thresholds_v1',
  weekStart: 'acfc_week_start_v1',
} as const;

function readStringArray(key: string): string[] {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is string => typeof item === 'string');
  } catch {
    return [];
  }
}

function readThresholds(): AlertThresholds {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.thresholds);
    if (!raw) return structuredClone(DEFAULT_ALERT_THRESHOLDS);
    const parsed = JSON.parse(raw) as Partial<AlertThresholds>;
    if (!parsed || typeof parsed !== 'object') {
      return structuredClone(DEFAULT_ALERT_THRESHOLDS);
    }

    const destinations: Record<string, number> = {};
    if (parsed.destinations && typeof parsed.destinations === 'object') {
      for (const [k, v] of Object.entries(parsed.destinations)) {
        if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
          destinations[k] = v;
        }
      }
    }

    const regions: AlertThresholds['regions'] = {};
    if (parsed.regions && typeof parsed.regions === 'object') {
      for (const [k, v] of Object.entries(parsed.regions)) {
        if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
          regions[k as keyof AlertThresholds['regions']] = v;
        }
      }
    }

    return {
      destinations:
        Object.keys(destinations).length > 0
          ? destinations
          : structuredClone(DEFAULT_ALERT_THRESHOLDS.destinations),
      regions:
        Object.keys(regions).length > 0
          ? regions
          : structuredClone(DEFAULT_ALERT_THRESHOLDS.regions),
    };
  } catch {
    return structuredClone(DEFAULT_ALERT_THRESHOLDS);
  }
}

function readWeekStart(): WeekStart {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.weekStart);
    if (raw === '0') return 0;
    if (raw === '1') return 1;
    return 1;
  } catch {
    return 1;
  }
}

function safeSetItem(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // 忽略隱私模式或容量已滿錯誤
  }
}

export function useUserPreferences() {
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() =>
    readStringArray(STORAGE_KEYS.favorites),
  );
  const [hiddenIds, setHiddenIds] = useState<string[]>(() =>
    readStringArray(STORAGE_KEYS.hidden),
  );
  const [alertThresholds, setAlertThresholdsState] = useState<AlertThresholds>(() =>
    readThresholds(),
  );
  const [weekStartsOn, setWeekStartsOnState] = useState<WeekStart>(() => readWeekStart());

  useEffect(() => {
    safeSetItem(STORAGE_KEYS.favorites, JSON.stringify(favoriteIds));
  }, [favoriteIds]);

  useEffect(() => {
    safeSetItem(STORAGE_KEYS.hidden, JSON.stringify(hiddenIds));
  }, [hiddenIds]);

  useEffect(() => {
    safeSetItem(STORAGE_KEYS.thresholds, JSON.stringify(alertThresholds));
  }, [alertThresholds]);

  useEffect(() => {
    safeSetItem(STORAGE_KEYS.weekStart, String(weekStartsOn));
  }, [weekStartsOn]);

  const toggleFavorite = useCallback((id: string) => {
    setFavoriteIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }, []);

  const hideDeal = useCallback((id: string) => {
    setHiddenIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
  }, []);

  const unhideDeal = useCallback((id: string) => {
    setHiddenIds((prev) => prev.filter((item) => item !== id));
  }, []);

  const clearHidden = useCallback(() => {
    setHiddenIds([]);
  }, []);

  const setAlertThresholds = useCallback((next: AlertThresholds) => {
    setAlertThresholdsState(next);
  }, []);

  const resetAlertThresholds = useCallback(() => {
    setAlertThresholdsState(structuredClone(DEFAULT_ALERT_THRESHOLDS));
  }, []);

  const setWeekStartsOn = useCallback((value: WeekStart) => {
    setWeekStartsOnState(value);
  }, []);

  return {
    favoriteIds,
    hiddenIds,
    alertThresholds,
    weekStartsOn,
    toggleFavorite,
    hideDeal,
    unhideDeal,
    clearHidden,
    setAlertThresholds,
    resetAlertThresholds,
    setWeekStartsOn,
  };
}
