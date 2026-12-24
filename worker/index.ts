import {
  onRequestGet as flightsGet,
  onRequestOptions as flightsOptions,
} from '../functions/api/flights';
import {
  onRequestOptions as syncOptions,
  onRequestPost as syncPost,
} from '../functions/api/sync';
import {
  onRequestOptions as triggerOptions,
  onRequestPost as triggerPost,
} from '../functions/api/trigger';
import { jsonResponse } from '../shared/cfUtils';

function createEventContext(
  request: Request,
  env: Env,
  execCtx: ExecutionContext,
): EventContext<Env> {
  return {
    request,
    env,
    params: {},
    waitUntil: (promise) => execCtx.waitUntil(promise),
    next: async () => new Response(null, { status: 404 }),
  };
}

export default {
  async fetch(
    request: Request,
    env: Env,
    execCtx: ExecutionContext,
  ): Promise<Response> {
    const url = new URL(request.url);
    const { pathname } = url;
    const method = request.method.toUpperCase();

    if (pathname.startsWith('/api/')) {
      const ctx = createEventContext(request, env, execCtx);

      if (pathname === '/api/flights') {
        if (method === 'OPTIONS') return flightsOptions(ctx);
        if (method === 'GET') return flightsGet(ctx);
        return jsonResponse({ error: 'Method Not Allowed' }, 405, {
          Allow: 'GET, OPTIONS',
          'Cache-Control': 'no-store',
        });
      }

      if (pathname === '/api/sync') {
        if (method === 'OPTIONS') return syncOptions(ctx);
        if (method === 'POST') return syncPost(ctx);
        return jsonResponse({ error: 'Method Not Allowed' }, 405, {
          Allow: 'POST, OPTIONS',
          'Cache-Control': 'no-store',
        });
      }

      if (pathname === '/api/trigger') {
        if (method === 'OPTIONS') return triggerOptions(ctx);
        if (method === 'POST') return triggerPost(ctx);
        return jsonResponse({ error: 'Method Not Allowed' }, 405, {
          Allow: 'POST, OPTIONS',
          'Cache-Control': 'no-store',
        });
      }

      return jsonResponse({ error: 'API 端點不存在' }, 404, {
        'Cache-Control': 'no-store',
      });
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response('Not Found', { status: 404 });
  },
};
