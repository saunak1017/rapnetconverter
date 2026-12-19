export type StaffEnv = {
  DB: D1Database;
  APP_PASSWORD?: string;
  app_password?: string;
  VITE_APP_PASSWORD?: string;
};
export const reply = (data: unknown, status = 200, cookie?: string) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store", ...(cookie ? { "Set-Cookie": cookie } : {}) },
  });
export const sameSite = (r: Request) => r.headers.get("origin") === new URL(r.url).origin;
const name = "__Host-sgi";
const encoder = new TextEncoder();
const signature = async (password: string, value: string) => {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return btoa(
    String.fromCharCode(...new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(value)))),
  );
};
function equal(a: string, b: string) {
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let i = 0; i < a.length; i++) difference |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return difference === 0;
}
// A previously bundled VITE password may only unlock the original creation workflow.
function staffPassword(env: StaffEnv) {
  return env.APP_PASSWORD || env.app_password;
}
function password(env: StaffEnv) {
  return staffPassword(env) || env.VITE_APP_PASSWORD;
}
export async function authorized(request: Request, env: StaffEnv, creationOnly = false) {
  const secret = password(env);
  if (!secret || (!staffPassword(env) && !creationOnly)) return false;
  const cookie = request.headers
    .get("Cookie")
    ?.split(/;\s*/)
    .find((c) => c.startsWith(name + "="))
    ?.slice(name.length + 1);
  if (!cookie) return false;
  const [expires, mac] = cookie.split(".");
  return (
    !!mac &&
    Number(expires) > Date.now() &&
    equal(mac, await signature(secret, (staffPassword(env) ? "staff:" : "create:") + expires))
  );
}
export async function session(request: Request, env: StaffEnv) {
  const secret = password(env);
  const ok = () => reply({ ok: true, history: !!staffPassword(env) });
  if (request.method === "GET")
    return (await authorized(request, env, true)) ? ok() : reply({ ok: false }, 401);
  if (!sameSite(request)) return reply({ error: "Invalid origin" }, 403);
  const attributes = "; Secure; HttpOnly; SameSite=Strict; Path=/; Max-Age=";
  if (request.method === "DELETE") return reply({ ok: false }, 200, name + "=" + attributes + "0");
  if (request.method !== "POST") return reply({}, 405);
  if (!secret)
    return reply({ error: "Set APP_PASSWORD in Cloudflare Pages and redeploy to unlock staff access." }, 503);
  const ip = request.headers.get("CF-Connecting-IP") || "local";
  const now = Date.now();
  const db = env.DB;
  await db
    .prepare(
      "CREATE TABLE IF NOT EXISTS staff_login_attempts (ip TEXT PRIMARY KEY, attempts INTEGER, until_ms INTEGER)",
    )
    .run();
  await db.prepare("DELETE FROM staff_login_attempts WHERE until_ms<=?").bind(now).run();
  const count = await db
    .prepare(
      "INSERT INTO staff_login_attempts VALUES (?,1,?) ON CONFLICT(ip) DO UPDATE SET attempts=attempts+1 RETURNING attempts",
    )
    .bind(ip, now + 600000)
    .first<{ attempts: number }>();
  if (!count || count.attempts > 15)
    return reply({ error: "Too many attempts. Try again in 10 minutes." }, 429);
  const input = await request.json<{ password: string }>().catch(() => null);
  if (typeof input?.password !== "string" || !equal(input.password, secret))
    return reply({ error: "Incorrect password." }, 401);
  await db.prepare("DELETE FROM staff_login_attempts WHERE ip=?").bind(ip).run();
  const expires = String(now + 12 * 3600000);
  const mac = await signature(secret, (staffPassword(env) ? "staff:" : "create:") + expires);
  return reply(
    { ok: true, history: !!staffPassword(env) },
    200,
    name + "=" + expires + "." + mac + attributes + "43200",
  );
}
