import { timingSafeEqual } from 'node:crypto';
import { Buffer } from 'node:buffer';

const lesson = 'breakfast-v1';
const foodOrders = [[0, 2], [1, 3], [1, 2]];
const pointsPerOrder = 10;

function authorized(request, password) {
  const match = /^Basic ([A-Za-z0-9+/]+={0,2})$/i.exec(request.headers.get('Authorization') ?? '');
  if (!match || match[1].length > 2048) return false;
  const input = Buffer.from(match[1], 'base64');
  const expected = Buffer.from('family:' + password, 'utf8');
  if (input.length !== expected.length) {
    timingSafeEqual(expected, expected);
    return false;
  }
  return timingSafeEqual(input, expected);
}

const headers = {
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'DENY'
};

function json(data, status = 200) {
  return Response.json(data, {status, headers});
}

async function scores(db) {
  const {results} = await db.prepare(
    'SELECT player, COUNT(*) AS completed FROM completed_orders GROUP BY player'
  ).all();
  const totals = {jj: 0, doudou: 0};
  for (const row of results) totals[row.player] = row.completed * pointsPerOrder;
  return totals;
}

async function recordOrder(request, env, origin) {
  if (request.headers.get('Origin') !== origin) return json({error:'invalid_origin'}, 403);
  if (!/^application\/json(?:;|$)/i.test(request.headers.get('Content-Type') ?? '')) {
    return json({error:'unsupported_content_type'}, 415);
  }
  if (!request.body) return json({error:'invalid_order'}, 400);
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let raw = '';
  let size = 0;
  for (;;) {
    const {done,value} = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 1024) {
      await reader.cancel();
      return json({error:'order_too_large'}, 413);
    }
    raw += decoder.decode(value,{stream:true});
  }
  let order;
  try { order = JSON.parse(raw + decoder.decode()); } catch { return json({error:'invalid_order'},400); }
  const {player, mode, step, answer} = order ?? {};
  if (!['jj','doudou'].includes(player) || !['food','words'].includes(mode) ||
      !Number.isInteger(step) || step < 0 || step >= foodOrders.length || !Array.isArray(answer)) {
    return json({error:'invalid_order'},400);
  }
  const expected = mode === 'words' ? [0,1,2,3] : foodOrders[step];
  const correct = answer.length === expected.length &&
    expected.every((id,index) => mode === 'words' ? answer[index] === id : answer.includes(id));
  if (!correct) return json({error:'incorrect_answer'},422);
  const result = await env.DB.prepare(
    'INSERT INTO completed_orders (player, lesson, mode, order_number) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING'
  ).bind(player, lesson, mode, step).run();
  return json({scores:await scores(env.DB), added:result.meta.changes === 1 ? pointsPerOrder : 0});
}

export default {
  async fetch(request,env) {
    if (!env.FAMILY_PASSWORD || !env.DB || !env.ASSETS) return json({error:'site_not_configured'},503);
    if (!authorized(request,env.FAMILY_PASSWORD)) {
      return new Response('Sign in to the family game.',{
        status:401,headers:{...headers,'WWW-Authenticate':'Basic realm="Turtle Island", charset="UTF-8"'}
      });
    }
    const url = new URL(request.url);
    try {
      if (url.pathname === '/api/scores' && request.method === 'GET') return json(await scores(env.DB));
      if (url.pathname === '/api/orders' && request.method === 'POST') return await recordOrder(request,env,url.origin);
      if (url.pathname.startsWith('/api/')) return json({error:'not_found'},404);
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        return new Response(null,{status:405,headers:{...headers,Allow:'GET, HEAD'}});
      }
      const asset = await env.ASSETS.fetch(request);
      const assetHeaders = new Headers(asset.headers);
      for (const [name,value] of Object.entries(headers)) assetHeaders.set(name,value);
      assetHeaders.set('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'");
      return new Response(asset.body,{status:asset.status,statusText:asset.statusText,headers:assetHeaders});
    } catch {
      return json({error:'temporarily_unavailable'},503);
    }
  }
};
