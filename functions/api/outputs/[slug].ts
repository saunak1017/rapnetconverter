import { reply } from "../../../server/staff";
import { type Proposal } from "../../../src/lib/catalog";
export function publicProposal(data: Proposal, slug: string) {
  const { preparedFor, request, preparer, createdAt, layout, columns } = data;
  const rows = data.rows.map((row) => Object.fromEntries(columns.map((c) => [c.key, row[c.key] ?? ""])));
  const mediaByRowIndex = Object.fromEntries(
    Object.entries(data.mediaByRowIndex ?? {}).map(([i, m]) => [
      i,
      { mediaType: m.mediaType, dataUrl: "/api/outputs/" + encodeURIComponent(slug) + "?media=" + i },
    ]),
  );
  return { preparedFor, request, preparer, createdAt, layout, columns, rows, mediaByRowIndex };
}
export const onRequestGet: PagesFunction<{ DB: D1Database }> = async ({ request, env, params }) => {
  const slug = String(params.slug);
  const row = await env.DB.prepare("SELECT id,payload FROM rapnet_outputs WHERE slug=?")
    .bind(slug)
    .first<{ id: string; payload: string }>();
  if (!row) return reply({ error: "Proposal unavailable." }, 404);
  const data: Proposal = JSON.parse(row.payload);
  const index = new URL(request.url).searchParams.get("media");
  if (index === null) return reply(publicProposal(data, slug));
  if (!/^\d+$/.test(index) || !data.mediaByRowIndex?.[index]) return reply({}, 404);
  const chunks = await env.DB.prepare(
    "SELECT data FROM rapnet_output_media_chunks WHERE output_id=? AND row_index=? ORDER BY chunk_index",
  )
    .bind(row.id, index)
    .all<{ data: string }>();
  const encoded = chunks.results.map((c) => c.data).join("") || data.mediaByRowIndex[index].dataUrl || "";
  const prefix = encoded.match(/^data:(image\/(?:jpeg|jpg|png|webp|avif|gif)|video\/(?:mp4|webm));base64,/i);
  if (!prefix) return reply({}, 404);
  const bytes = Uint8Array.from(atob(encoded.slice(prefix[0].length)), (c) => c.charCodeAt(0));
  return new Response(bytes, {
    headers: {
      "Content-Type": prefix[1],
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
};
