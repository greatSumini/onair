// Cloudflare D1 바인딩을 Vercel·Mac mini에 내부 HTTP API로 중계하는 얇은 Cloudflare Worker.
// D1 관리용 REST API의 전역 rate limit을 피하고 D1 binding을 직접 쓴다.

interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  all<T = Record<string, unknown>>(): Promise<{ results: T[]; meta?: { changes?: number } }>;
  run(): Promise<{ success: boolean; meta?: { changes?: number } }>;
}

interface D1Database {
  prepare(sql: string): D1PreparedStatement;
  batch<T = Record<string, unknown>>(
    statements: D1PreparedStatement[],
  ): Promise<{ results: T[]; meta?: { changes?: number } }[]>;
}

export interface Env {
  DB: D1Database;
  D1_GATEWAY_TOKEN: string;
}

function timingSafeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  if (ab.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < ab.length; i += 1) diff |= ab[i] ^ bb[i];
  return diff === 0;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === 'GET' && url.pathname === '/health') {
      return json({ ok: true });
    }
    const auth = request.headers.get('authorization') ?? '';
    const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
    if (!env.D1_GATEWAY_TOKEN || !token || !timingSafeEqual(token, env.D1_GATEWAY_TOKEN)) {
      return json({ error: 'unauthorized' }, 401);
    }
    if (request.method !== 'POST') return json({ error: 'method not allowed' }, 405);

    try {
      if (url.pathname === '/query') {
        const { sql, params = [] } = (await request.json()) as { sql: string; params?: unknown[] };
        if (typeof sql !== 'string' || !sql.trim()) return json({ error: 'invalid sql' }, 400);
        const res = await env.DB.prepare(sql).bind(...params).all();
        return json({ results: res.results ?? [], changes: res.meta?.changes ?? 0 });
      }
      if (url.pathname === '/batch') {
        const { statements = [] } = (await request.json()) as {
          statements: { sql: string; params?: unknown[] }[];
        };
        if (!Array.isArray(statements) || statements.length === 0) return json({ error: 'invalid batch' }, 400);
        const prepared = statements.map((s) => env.DB.prepare(s.sql).bind(...(s.params ?? [])));
        const results = await env.DB.batch(prepared);
        return json({
          results: results.map((r) => ({ results: r.results ?? [], changes: r.meta?.changes ?? 0 })),
        });
      }
      return json({ error: 'not found' }, 404);
    } catch (error) {
      return json({ error: error instanceof Error ? error.message : 'db error' }, 500);
    }
  },
};
