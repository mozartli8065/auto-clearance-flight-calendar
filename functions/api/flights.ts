import {
  KV_LATEST_KEY,
  corsPreflightResponse,
  jsonResponse,
} from '../../shared/cfUtils';

export const onRequestOptions: PagesFunction<Env> = async () => {
  return corsPreflightResponse('GET, OPTIONS');
};

export const onRequestGet: PagesFunction<Env> = async ({ env }) => {
  try {
    if (!env.FLIGHTS_KV) {
      return jsonResponse(
        { error: '尚未綁定 FLIGHTS_KV，請於 Cloudflare Pages 設定 KV Namespace', code: 'KV_NOT_BOUND' },
        404,
        { 'Cache-Control': 'no-store' },
      );
    }

    const raw = await env.FLIGHTS_KV.get(KV_LATEST_KEY, 'text');
    if (!raw) {
      return jsonResponse(
        { error: '尚未有雲端同步資料', code: 'KV_EMPTY' },
        404,
        { 'Cache-Control': 'no-store' },
      );
    }

    return new Response(raw, {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'public, max-age=60, stale-while-revalidate=300',
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : '未知錯誤';
    return jsonResponse(
      { error: `讀取機票資料失敗：${message}` },
      500,
      { 'Cache-Control': 'no-store' },
    );
  }
};
