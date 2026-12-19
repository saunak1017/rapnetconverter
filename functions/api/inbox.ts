import { authorized, reply, type StaffEnv } from "../../server/staff";
import { ensureRequestStore } from "../../server/requestStore";
import type { RequestBody, RequestEnv } from "../../server/proposalRequests";
import { getRequestColumns, getStoneSummary } from "../../src/lib/proposalRequests";
import type { Proposal } from "../../src/lib/catalog";
import type { RequestColumns } from "../../src/lib/proposalRequests";

export const onRequestGet: PagesFunction<StaffEnv & RequestEnv> = async ({ request, env }) => {
  if (!(await authorized(request, env))) return reply({ error: "Sign in to view requests." }, 401);
  const before = Number(new URL(request.url).searchParams.get("before") || Number.MAX_SAFE_INTEGER);
  if (!Number.isSafeInteger(before) || before < 1) return reply({}, 400);
  try {
    await ensureRequestStore(env.DB);
    const { results } = await env.DB.prepare(
      `SELECT r.rowid AS cursor,r.request_id,r.request_payload,r.created_at,r.email_id,o.slug,
   CASE WHEN json_valid(o.payload) THEN json_remove(o.payload,'$.mediaByRowIndex') ELSE NULL END AS payload
   FROM rapnet_proposal_requests r JOIN rapnet_outputs o ON o.id=r.output_id WHERE r.rowid < ? ORDER BY r.rowid DESC LIMIT 5`,
    )
      .bind(before)
      .all<{
        cursor: number;
        request_id: string;
        request_payload: string;
        created_at: number;
        email_id: string | null;
        slug: string;
        payload: string;
      }>();
    const entries = results.map((r) => {
      const base = { cursor: r.cursor, slug: r.slug, createdAt: r.created_at, emailed: !!r.email_id };
      try {
        const p = JSON.parse(r.payload) as Proposal & { requestColumns?: RequestColumns };
        const data = JSON.parse(r.request_payload) as RequestBody;
        const fields = p.requestColumns ?? getRequestColumns(p.columns, p.rows);
        return {
          ...base,
          customer: String(p.preparedFor || "Unassigned"),
          notes: data.generalNotes,
          items: data.selections.map((s) => {
            const stone = getStoneSummary(p.rows[s.rowIndex], fields);
            return {
              id: stone.styleNumber === "Not provided" ? "Item " + (s.rowIndex + 1) : stone.styleNumber,
              price: stone.total,
              per: stone.perCarat,
              type: s.type,
              comments: s.comments,
            };
          }),
        };
      } catch {
        return {
          ...base,
          customer: "Unavailable",
          notes: "This older request could not be read.",
          items: [],
        };
      }
    });
    return reply({
      entries,
      before: entries.length === 5 ? entries[4].cursor : null,
      emailConfigured: !!(env.RESEND_API_KEY || env.resend_api_key)?.trim(),
    });
  } catch {
    return reply(
      { error: "Could not read customer requests. Check the production DB binding and request table." },
      503,
    );
  }
};
