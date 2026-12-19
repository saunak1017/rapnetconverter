import { authorized, reply, sameSite, type StaffEnv } from "../../server/staff";
import { summary, type Proposal } from "../../src/lib/catalog";
export const onRequest: PagesFunction<StaffEnv> = async ({ request, env }) => {
  if (!(await authorized(request, env))) return reply({ error: "Sign in to access proposal history." }, 401);
  const params = new URL(request.url).searchParams;
  const slug = params.get("slug");
  if (request.method === "DELETE") {
    if (!sameSite(request) || !slug || params.get("confirm") !== slug) return reply({}, 403);
    const result = await env.DB.prepare("DELETE FROM rapnet_outputs WHERE slug=?").bind(slug).run();
    return result.meta.changes ? reply({ ok: true }) : reply({ error: "Already deleted." }, 404);
  }
  if (request.method !== "GET") return reply({}, 405);
  if (slug) {
    const row = await env.DB.prepare("SELECT payload FROM rapnet_outputs WHERE slug=?")
      .bind(slug)
      .first<{ payload: string }>();
    return row ? reply(JSON.parse(row.payload)) : reply({ error: "Proposal no longer exists." }, 404);
  }

  // Bound payload bytes as well as row count. Old records can contain inline media.
  const before = Number(params.get("before") || Number.MAX_SAFE_INTEGER);
  if (!Number.isSafeInteger(before) || before <= 0) return reply({}, 400);
  const limit = params.get("single") === "1" ? 1 : 40;
  try {
    const rows = await env.DB.prepare(
      "SELECT rowid AS cursor,slug,length(CAST(payload AS BLOB)) AS bytes FROM rapnet_outputs WHERE rowid < ? ORDER BY rowid DESC LIMIT ?",
    )
      .bind(before, limit + 1)
      .all<{ cursor: number; slug: string; bytes: number }>();
    const batch = [];
    let bytes = 0;
    for (const row of rows.results) {
      if (batch.length && (bytes + row.bytes > 400000 || batch.length >= limit)) break;
      batch.push(row);
      bytes += row.bytes;
    }
    const last = batch[batch.length - 1];
    const next = last && batch.length < rows.results.length ? last.cursor : null;
    const history: ReturnType<typeof summary>[] = [],
      skipped: string[] = [];
    if (last) {
      // Strip embedded media in SQLite instead of passing it through the Worker.
      const data = await env.DB.prepare(
        `SELECT slug,created_at, CASE WHEN json_valid(payload) THEN json_remove(payload,'$.mediaByRowIndex') ELSE NULL END AS payload
         FROM rapnet_outputs WHERE rowid >= ? AND rowid < ? ORDER BY rowid DESC`,
      )
        .bind(last.cursor, before)
        .all<{ slug: string; created_at: string; payload: string }>();
      for (const r of data.results) {
        try {
          const p = JSON.parse(r.payload) as Proposal;
          const date = historyDate(r.created_at, p.createdAt);
          history.push(summary({ ...p, createdAt: date }, r.slug));
        } catch {
          skipped.push(r.slug);
        }
      }
    }
    return reply({ history, skipped, before: next });
  } catch (error) {
    console.error("Proposal history query failed", error instanceof Error ? error.name : "DB");
    return reply(
      {
        error:
          "The proposal database could not be read. Check the production DB binding and rapnet_outputs table.",
      },
      503,
    );
  }
};

export function historyDate(...values: unknown[]) {
  for (const value of values) {
    if (value == null || value === "") continue;
    const raw = String(value).trim();
    const ms = /^\d{10,13}$/.test(raw) ? Number(raw) * (raw.length === 10 ? 1000 : 1) : Date.parse(raw);
    if (Number.isFinite(ms)) return new Date(ms).toISOString();
  }
  return "";
}
