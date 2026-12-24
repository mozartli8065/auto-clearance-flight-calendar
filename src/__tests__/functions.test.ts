import { afterEach, describe, expect, it, vi } from 'vitest';
import { onRequestGet as flightsGet } from '../../functions/api/flights';
import { onRequestPost as syncPost } from '../../functions/api/sync';
import { onRequestPost as triggerPost } from '../../functions/api/trigger';
import worker from '../../worker/index';
import { fetchFlightPayload } from '../services/api';
import { KV_LATEST_KEY } from '../../shared/cfUtils';
import type { FlightPayload } from '../types/flight';

function createMemoryKV() {
  const store = new Map<string, string>();
  return {
    store,
    async get(key: string, type?: 'text' | 'json') {
      const value = store.get(key) ?? null;
      if (value === null) return null;
      return type === 'json' ? JSON.parse(value) : value;
    },
    async put(key: string, value: string) {
      store.set(key, value);
    },
    async delete(key: string) {
      store.delete(key);
    },
  };
}

function makeCtx(request: Request, env: Record<string, unknown>) {
  return {
    request,
    env,
    params: {},
    waitUntil: () => {},
    next: async () => new Response(null, { status: 404 }),
  } as Parameters<typeof flightsGet>[0];
}

const samplePayload: FlightPayload = {
  lastSyncedAt: '2026-12-24T16:00:00+08:00',
  deals: [
    {
      id: 'deal-1',
      departDate: '2027-01-10',
      origin: '桃園(TPE)',
      destination: '東京',
      region: 'japan',
      airline: '酷航',
      price: 6999,
      isNew: true,
      sourceId: 'kkday_planned',
      sourceName: 'KKday 計畫機票',
      sourceUrl: 'https://www.kkday.com/',
      firstSeenAt: '2026-12-24T16:00:00+08:00',
      updatedAt: '2026-12-24T16:00:00+08:00',
    },
  ],
  sources: [
    {
      sourceId: 'kkday_planned',
      sourceName: 'KKday 計畫機票',
      url: 'https://www.kkday.com/',
      status: 'ok',
      dealCount: 1,
      lastRunAt: '2026-12-24T16:00:00+08:00',
    },
  ],
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Cloudflare Pages Functions API', () => {
  it('GET /api/flights 在 KV 空白時回傳 404 JSON，有資料時回傳 200 與快取標頭', async () => {
    const kv = createMemoryKV();
    const req = new Request('https://site.pages.dev/api/flights');

    const emptyRes = await flightsGet(makeCtx(req, { FLIGHTS_KV: kv }));
    expect(emptyRes.status).toBe(404);
    expect(emptyRes.headers.get('content-type')).toContain('application/json');

    await kv.put(KV_LATEST_KEY, JSON.stringify(samplePayload));
    const okRes = await flightsGet(makeCtx(req, { FLIGHTS_KV: kv }));
    expect(okRes.status).toBe(200);
    expect(okRes.headers.get('cache-control')).toContain('max-age=60');
    const json = (await okRes.json()) as FlightPayload;
    expect(json.deals[0].destination).toBe('東京');
  });

  it('POST /api/sync 驗證 X-Sync-Secret 與 payload 結構後寫入 KV', async () => {
    const kv = createMemoryKV();
    const env = { FLIGHTS_KV: kv, SYNC_SECRET: 'super-secret' };

    const unauth = await syncPost(
      makeCtx(
        new Request('https://site.pages.dev/api/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Sync-Secret': 'wrong' },
          body: JSON.stringify(samplePayload),
        }),
        env,
      ),
    );
    expect(unauth.status).toBe(401);

    const badJson = await syncPost(
      makeCtx(
        new Request('https://site.pages.dev/api/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Sync-Secret': 'super-secret' },
          body: JSON.stringify({ lastSyncedAt: '2026-12-24', deals: 'invalid', sources: [] }),
        }),
        env,
      ),
    );
    expect(badJson.status).toBe(400);

    const ok = await syncPost(
      makeCtx(
        new Request('https://site.pages.dev/api/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Sync-Secret': 'super-secret' },
          body: JSON.stringify(samplePayload),
        }),
        env,
      ),
    );
    expect(ok.status).toBe(200);
    const body = (await ok.json()) as { ok: boolean; dealCount: number };
    expect(body.ok).toBe(true);
    expect(body.dealCount).toBe(1);
    expect(kv.store.has(KV_LATEST_KEY)).toBe(true);
  });

  it('POST /api/trigger 驗證 PIN 並呼叫 GitHub workflow_dispatch API', async () => {
    const req = () =>
      new Request('https://site.pages.dev/api/trigger', {
        method: 'POST',
        headers: { 'X-Trigger-Pin': '202699' },
      });

    const missingEnv = await triggerPost(makeCtx(req(), {}));
    expect(missingEnv.status).toBe(503);

    const env = {
      GITHUB_PAT: 'ghp_test',
      GITHUB_REPO: 'demo/flight-calendar',
      TRIGGER_PIN: '202699',
    };

    const badPin = await triggerPost(
      makeCtx(
        new Request('https://site.pages.dev/api/trigger', {
          method: 'POST',
          headers: { 'X-Trigger-Pin': '0000' },
        }),
        env,
      ),
    );
    expect(badPin.status).toBe(401);

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    const okRes = await triggerPost(makeCtx(req(), env));
    expect(okRes.status).toBe(202);
    expect(fetchSpy).toHaveBeenCalledWith(
      'https://api.github.com/repos/demo/flight-calendar/actions/workflows/collect-flights.yml/dispatches',
      expect.objectContaining({ method: 'POST' }),
    );

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response('Bad credentials', { status: 401 }),
    );
    const failRes = await triggerPost(makeCtx(req(), env));
    expect(failRes.status).toBe(502);
  });
});

describe('Cloudflare Workers Static Assets 入口 (worker/index.ts)', () => {
  const execCtx = {
    waitUntil: () => {},
    passThroughOnException: () => {},
  };

  it('正確路由 /api/* 端點、處理 405/404 並將靜態資源交給 ASSETS binding', async () => {
    const kv = createMemoryKV();
    const assetsFetch = vi.fn(async () => new Response('<html>SPA</html>', { status: 200 }));
    const env = {
      ASSETS: { fetch: assetsFetch },
      FLIGHTS_KV: kv,
      SYNC_SECRET: 'secret-123',
      GITHUB_PAT: 'ghp_test',
      GITHUB_REPO: 'demo/flight-calendar',
      TRIGGER_PIN: '202699',
    };

    const emptyFlights = await worker.fetch(
      new Request('https://app.workers.dev/api/flights'),
      env,
      execCtx,
    );
    expect(emptyFlights.status).toBe(404);

    const wrongMethod = await worker.fetch(
      new Request('https://app.workers.dev/api/sync', { method: 'GET' }),
      env,
      execCtx,
    );
    expect(wrongMethod.status).toBe(405);

    const syncRes = await worker.fetch(
      new Request('https://app.workers.dev/api/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Sync-Secret': 'secret-123' },
        body: JSON.stringify(samplePayload),
      }),
      env,
      execCtx,
    );
    expect(syncRes.status).toBe(200);

    const flightsOk = await worker.fetch(
      new Request('https://app.workers.dev/api/flights'),
      env,
      execCtx,
    );
    expect(flightsOk.status).toBe(200);

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response(null, { status: 204 }));
    const triggerRes = await worker.fetch(
      new Request('https://app.workers.dev/api/trigger', {
        method: 'POST',
        headers: { 'X-Trigger-Pin': '202699' },
      }),
      env,
      execCtx,
    );
    expect(triggerRes.status).toBe(202);

    const unknownApi = await worker.fetch(
      new Request('https://app.workers.dev/api/unknown'),
      env,
      execCtx,
    );
    expect(unknownApi.status).toBe(404);

    const pageRes = await worker.fetch(
      new Request('https://app.workers.dev/calendar'),
      env,
      execCtx,
    );
    expect(pageRes.status).toBe(200);
    expect(assetsFetch).toHaveBeenCalledTimes(1);
  });
});

describe('fetchFlightPayload 自動降級策略', () => {
  it('當 /api/flights 回傳 HTML（SPA fallback）時自動退回 /data/flights.json', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.startsWith('/api/flights')) {
        return new Response('<!doctype html><html></html>', {
          status: 200,
          headers: { 'Content-Type': 'text/html' },
        });
      }
      if (url.startsWith('/data/flights.json')) {
        return new Response(JSON.stringify(samplePayload), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(null, { status: 404 });
    });

    const result = await fetchFlightPayload();
    expect(result.source).toBe('local_json');
    expect(result.payload.deals).toHaveLength(1);
  });
});
