export const KV_LATEST_KEY = 'latest_payload';

const BASE_CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
};

export function jsonResponse(
  data: unknown,
  status = 200,
  extraHeaders: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...BASE_CORS_HEADERS,
      ...extraHeaders,
    },
  });
}

export function corsPreflightResponse(methods: string): Response {
  return new Response(null, {
    status: 204,
    headers: {
      ...BASE_CORS_HEADERS,
      'Access-Control-Allow-Methods': methods,
      'Access-Control-Allow-Headers': 'Content-Type, X-Sync-Secret, X-Trigger-Pin',
      'Access-Control-Max-Age': '86400',
    },
  });
}

/**
 * 跨環境（Cloudflare Workers / Node.js）常數時間字串比對，降低 timing attack 風險。
 */
export function constantTimeEqual(a: string, b: string): boolean {
  const encoder = new TextEncoder();
  const bytesA = encoder.encode(a);
  const bytesB = encoder.encode(b);
  const maxLen = Math.max(bytesA.length, bytesB.length);
  let diff = bytesA.length ^ bytesB.length;
  for (let i = 0; i < maxLen; i += 1) {
    diff |= (bytesA[i] ?? 0) ^ (bytesB[i] ?? 0);
  }
  return diff === 0;
}

export type PayloadValidationResult =
  | { ok: true; dealCount: number; sourceCount: number; lastSyncedAt: string }
  | { ok: false; error: string };

const MAX_DEALS = 5000;

export function validateFlightPayload(body: unknown): PayloadValidationResult {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, error: 'Payload 必須為 JSON 物件' };
  }

  const record = body as Record<string, unknown>;
  if (typeof record.lastSyncedAt !== 'string' || !record.lastSyncedAt.trim()) {
    return { ok: false, error: '缺少有效的 lastSyncedAt 字串欄位' };
  }

  if (!Array.isArray(record.deals)) {
    return { ok: false, error: 'deals 必須為陣列' };
  }

  if (record.deals.length > MAX_DEALS) {
    return { ok: false, error: `deals 筆數超過上限 (${MAX_DEALS})` };
  }

  for (let i = 0; i < record.deals.length; i += 1) {
    const item = record.deals[i];
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      return { ok: false, error: `deals[${i}] 必須為物件` };
    }
    const deal = item as Record<string, unknown>;
    if (
      typeof deal.id !== 'string' ||
      typeof deal.departDate !== 'string' ||
      typeof deal.destination !== 'string' ||
      typeof deal.price !== 'number' ||
      !Number.isFinite(deal.price) ||
      deal.price <= 0 ||
      typeof deal.sourceId !== 'string' ||
      typeof deal.sourceUrl !== 'string'
    ) {
      return { ok: false, error: `deals[${i}] 缺少必要欄位或型別不符` };
    }
  }

  if (!Array.isArray(record.sources)) {
    return { ok: false, error: 'sources 必須為陣列' };
  }

  return {
    ok: true,
    dealCount: record.deals.length,
    sourceCount: record.sources.length,
    lastSyncedAt: record.lastSyncedAt,
  };
}
