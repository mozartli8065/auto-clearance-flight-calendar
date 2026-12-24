import type { FlightPayload } from '../types/flight';
import { MOCK_FLIGHT_PAYLOAD } from '../utils/mockData';

export type DataSourceMode = 'api' | 'local_json' | 'mock';

export interface FetchFlightResult {
  payload: FlightPayload;
  source: DataSourceMode;
}

function isValidPayload(data: unknown): data is FlightPayload {
  if (!data || typeof data !== 'object') return false;
  const candidate = data as Partial<FlightPayload>;
  return (
    typeof candidate.lastSyncedAt === 'string' &&
    Array.isArray(candidate.deals) &&
    Array.isArray(candidate.sources)
  );
}

async function tryFetchJson(url: string): Promise<FlightPayload | null> {
  try {
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const contentType = res.headers.get('content-type') ?? '';
    // 防止本機 Vite SPA fallback 回傳 index.html 導致 JSON 解析錯誤
    if (!contentType.toLowerCase().includes('application/json')) return null;
    const data: unknown = await res.json();
    return isValidPayload(data) ? data : null;
  } catch {
    return null;
  }
}

export async function fetchFlightPayload(bustCache = false): Promise<FetchFlightResult> {
  const qs = bustCache ? `?t=${Date.now()}` : '';

  const apiPayload = await tryFetchJson(`/api/flights${qs}`);
  if (apiPayload) {
    return { payload: apiPayload, source: 'api' };
  }

  const localPayload = await tryFetchJson(`/data/flights.json${qs}`);
  if (localPayload) {
    return { payload: localPayload, source: 'local_json' };
  }

  return { payload: MOCK_FLIGHT_PAYLOAD, source: 'mock' };
}

export interface TriggerSyncResult {
  ok: boolean;
  isLocalMode?: boolean;
  message: string;
}

export async function triggerManualSync(pin?: string): Promise<TriggerSyncResult> {
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    };
    if (pin && pin.trim()) {
      headers['X-Trigger-Pin'] = pin.trim();
    }

    const res = await fetch('/api/trigger', {
      method: 'POST',
      headers,
    });

    const contentType = res.headers.get('content-type') ?? '';
    if (res.status === 404 || res.status === 405 || !contentType.toLowerCase().includes('application/json')) {
      return {
        ok: false,
        isLocalMode: true,
        message:
          '目前為本機展示模式（尚未連上 Cloudflare Pages Functions），已為您重新讀取本地快照資料。部署至 Cloudflare Pages 並設定環境變數後即可一鍵觸發 GitHub Actions 重抓。',
      };
    }

    const body = (await res.json()) as { message?: string; error?: string };
    if (!res.ok) {
      return {
        ok: false,
        message: body.error ?? body.message ?? `觸發失敗（HTTP ${res.status}），請確認驗證碼 PIN。`,
      };
    }

    return {
      ok: true,
      message: body.message ?? '已成功送出背景更新排程，預計 2～5 分鐘後同步完成。',
    };
  } catch {
    return {
      ok: false,
      isLocalMode: true,
      message:
        '目前為本機展示模式（無法連線至 /api/trigger），已為您重新讀取本地快照資料。部署至 Cloudflare Pages 並設定環境變數後即可一鍵觸發 GitHub Actions 重抓。',
    };
  }
}
