import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { Buffer } from 'node:buffer';

const lesson = 'breakfast-v1';
const foodOrders = [[0, 2], [1, 3], [1, 2]];
const pointsPerOrder = 10;

const cookieName = '__Host-turtle-family';
const sessionSeconds = 12 * 60 * 60;
const loginAssets = new Set(['/login', '/login.css', '/login.js']);

function safeEqual(expected, input) {
  if (expected.length !== input.length) {
    timingSafeEqual(expected, expected);
    return false;
  }
  return timingSafeEqual(expected, input);
}

function signSession(payload, password) {
  return createHmac('sha256', password).update('turtle-family-session-v1:' + payload).digest('base64url');
}

function authorized(request, password) {
  const cookies = (request.headers.get('Cookie') ?? '').split(';');
  const session = cookies.map(cookie => cookie.trim())
    .find(cookie => cookie.startsWith(cookieName + '='))?.slice(cookieName.length + 1);
  const match = /^(\d{1,12})\.([A-Za-z0-9_-]{22})\.([A-Za-z0-9_-]{43})$/.exec(session ?? '');
  if (!match) return false;
  const [, expiry, nonce, signature] = match;
  if (Number(expiry) <= Math.floor(Date.now() / 1000)) return false;
  const expected = signSession(expiry + '.' + nonce, password);
  return safeEqual(Buffer.from(expected), Buffer.from(signature));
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

async function readJson(request, maxBytes) {
  if (!/^application\/json(?:;|$)/i.test(request.headers.get('Content-Type') ?? '')) return {status:415};
  if (!request.body) return {status:400};
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let raw = '';
  let size = 0;
  for (;;) {
    const {done,value} = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      return {status:413};
    }
    raw += decoder.decode(value,{stream:true});
  }
  try { return {body:JSON.parse(raw + decoder.decode())}; } catch { return {status:400}; }
}

async function login(request, password, origin) {
  if (request.headers.get('Origin') !== origin) return json({error:'invalid_origin'}, 403);
  const {body,status} = await readJson(request,2048);
  if (status) return json({error:'invalid_login'},status);
  if (typeof body?.password !== 'string' || !body.password ||
      !safeEqual(Buffer.from(password), Buffer.from(body.password))) {
    return json({error:'incorrect_password'},401);
  }
  const expiry = Math.floor(Date.now() / 1000) + sessionSeconds;
  const payload = expiry + '.' + randomBytes(16).toString('base64url');
  const token = payload + '.' + signSession(payload, password);
  return new Response(null,{status:204,headers:{
    ...headers,
    'Set-Cookie':cookieName + '=' + token + '; Max-Age=' + sessionSeconds + '; Path=/; HttpOnly; Secure; SameSite=Lax'
  }});
}

async function recordOrder(request, env, origin) {
  if (request.headers.get('Origin') !== origin) return json({error:'invalid_origin'}, 403);
  const {body:order,status} = await readJson(request,1024);
  if (status) {
    const errors = {400:'invalid_order',413:'order_too_large',415:'unsupported_content_type'};
    return json({error:errors[status]},status);
  }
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

async function fetchAsset(request,env) {
  const asset = await env.ASSETS.fetch(request);
  const assetHeaders = new Headers(asset.headers);
  for (const [name,value] of Object.entries(headers)) assetHeaders.set(name,value);
  assetHeaders.set('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'");
  return new Response(asset.body,{status:asset.status,statusText:asset.statusText,headers:assetHeaders});
}

export default {
  async fetch(request,env) {
    if (!env.FAMILY_PASSWORD || !env.DB || !env.ASSETS) return json({error:'site_not_configured'},503);
    const url = new URL(request.url);
    const assetMethod = request.method === 'GET' || request.method === 'HEAD';
    try {
      if (url.pathname === '/api/login' && request.method === 'POST') {
        return await login(request,env.FAMILY_PASSWORD,url.origin);
      }
      if (assetMethod && loginAssets.has(url.pathname)) return await fetchAsset(request,env);
      if (!authorized(request,env.FAMILY_PASSWORD)) {
        if (assetMethod && (url.pathname === '/' || request.headers.get('Sec-Fetch-Mode') === 'navigate')) {
          return new Response(null,{status:302,headers:{...headers,Location:'/login'}});
        }
        return json({error:'login_required'},401);
      }
      if (url.pathname === '/api/scores' && request.method === 'GET') return json(await scores(env.DB));
      if (url.pathname === '/api/orders' && request.method === 'POST') return await recordOrder(request,env,url.origin);
      if (url.pathname.startsWith('/api/')) return json({error:'not_found'},404);
      if (!assetMethod) {
        return new Response(null,{status:405,headers:{...headers,Allow:'GET, HEAD'}});
      }
      return await fetchAsset(request,env);
    } catch {
      return json({error:'temporarily_unavailable'},503);
    }
  }
};
