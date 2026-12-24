import {
  KV_LATEST_KEY,
  constantTimeEqual,
  corsPreflightResponse,
  jsonResponse,
  validateFlightPayload,
} from '../../shared/cfUtils';

export const onRequestOptions: PagesFunction<Env> = async () => {
  return corsPreflightResponse('POST, OPTIONS');
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  if (!env.SYNC_SECRET) {
    return jsonResponse(
      { error: '伺服器尚未設定 SYNC_SECRET 環境變數' },
      500,
      { 'Cache-Control': 'no-store' },
    );
  }

  if (!env.FLIGHTS_KV) {
    return jsonResponse(
      { error: '伺服器尚未綁定 FLIGHTS_KV Namespace' },
      500,
      { 'Cache-Control': 'no-store' },
    );
  }

  const providedSecret = request.headers.get('X-Sync-Secret') ?? '';
  if (!providedSecret || !constantTimeEqual(providedSecret, env.SYNC_SECRET)) {
    return jsonResponse(
      { error: '驗證失敗：X-Sync-Secret 不正確' },
      401,
      { 'Cache-Control': 'no-store' },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonResponse(
      { error: '請求內容不是合法的 JSON' },
      400,
      { 'Cache-Control': 'no-store' },
    );
  }

  const validation = validateFlightPayload(body);
  if (!validation.ok) {
    return jsonResponse(
      { error: validation.error },
      400,
      { 'Cache-Control': 'no-store' },
    );
  }

  try {
    await env.FLIGHTS_KV.put(KV_LATEST_KEY, JSON.stringify(body));
    return jsonResponse(
      {
        ok: true,
        lastSyncedAt: validation.lastSyncedAt,
        dealCount: validation.dealCount,
        sourceCount: validation.sourceCount,
      },
      200,
      { 'Cache-Control': 'no-store' },
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : '未知錯誤';
    return jsonResponse(
      { error: `寫入 FLIGHTS_KV 失敗：${message}` },
      500,
      { 'Cache-Control': 'no-store' },
    );
  }
};
