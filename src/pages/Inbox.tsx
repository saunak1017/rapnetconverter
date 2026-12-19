import { useEffect, useState } from "react";
type Entry = {
  cursor: number;
  customer: string;
  slug: string;
  createdAt: number;
  emailed: boolean;
  notes: string;
  items: { id: string; type: string; comments: string; per: string; price: string }[];
};
type Page = { entries: Entry[]; before: number | null; emailConfigured: boolean };
export function Inbox() {
  const [data, setData] = useState<Page>();
  const [before, setBefore] = useState(0);
  const [version, refresh] = useState(0);
  const [error, setError] = useState("");
  const [busy, loading] = useState(true);
  useEffect(() => {
    const controller = new AbortController();
    loading(true);
    setError("");
    async function read() {
      const response = await fetch("/api/inbox" + (before ? "?before=" + before : ""), {
        signal: controller.signal,
        cache: "no-store",
      });
      if (!response.ok)
        throw Error(
          response.status === 401
            ? "Session expired. Sign in again."
            : "Could not load requests. Check the DB binding in Cloudflare.",
        );
      const page = (await response.json()) as Page;
      if (!controller.signal.aborted)
        setData((old) => ({
          ...page,
          entries: before && old ? [...old.entries, ...page.entries] : page.entries,
        }));
    }
    read()
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) loading(false);
      });
    return () => controller.abort();
  }, [before, version]);
  return (
    <main className="desk">
      <div className="spread">
        <h1>Customer requests</h1>
        <button
          className="btn"
          disabled={busy}
          onClick={() => {
            setBefore(0);
            refresh((v) => v + 1);
          }}
        >
          Refresh
        </button>
      </div>
      {data && !data.emailConfigured && (
        <p className="notice">
          Email notifications are off. Set RESEND_API_KEY in Cloudflare Pages and redeploy. New requests are
          saved here.
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      {data && !data.entries.length && <p>No customer requests yet.</p>}
      {data?.entries.map((e) => (
        <section key={e.cursor} className="paper inbox">
          <div className="spread">
            <h3>{e.customer}</h3>
            <a href={"/r/" + e.slug} target="_blank" rel="noreferrer">
              Proposal {e.slug} ↗
            </a>
          </div>
          <div className="spread">
            <small>
              {new Date(e.createdAt).toLocaleString("en-US", { timeZone: "America/New_York" })} ET
            </small>
            <span className={e.emailed ? "badge" : "notice"}>
              {e.emailed ? "Email accepted" : "Email unconfirmed"}
            </span>
          </div>
          {e.items.map((x, i) => (
            <div className="request-item" key={i}>
              <b>{x.id}</b>
              <strong>{x.type.toUpperCase()}</strong>
              <span>
                {x.per !== "Not provided" ? x.per + " /ct · " : ""}
                {x.price}
              </span>
              {x.comments && <span>{x.comments}</span>}
            </div>
          ))}
          {e.notes && <p>{e.notes}</p>}
        </section>
      ))}
      {busy ? (
        <p>Loading requests…</p>
      ) : (
        data?.before && (
          <button className="btn" onClick={() => setBefore(data.before!)}>
            Older requests
          </button>
        )
      )}
    </main>
  );
}
