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
  // Keyset pagination keeps large histories and media out of a single response.
  const after = Number(params.get("after") || 0);
  if (!Number.isSafeInteger(after) || after < 0) return reply({}, 400);
  const result = await env.DB.prepare(
    "SELECT rowid AS cursor,slug,created_at,payload FROM rapnet_outputs WHERE rowid>? ORDER BY rowid LIMIT 8",
  )
    .bind(after)
    .all<{ cursor: number; slug: string; created_at: string; payload: string }>();
  const history = [],
    skipped = [];
  for (const r of result.results) {
    try {
      const p = JSON.parse(r.payload) as Proposal;
      history.push(summary({ ...p, createdAt: r.created_at }, r.slug));
    } catch {
      skipped.push(r.slug);
    }
  }
  return reply({
    history,
    skipped,
    after: result.results.length === 8 ? result.results.at(-1)?.cursor : null,
  });
};
