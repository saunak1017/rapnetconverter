import { useContext, useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { HistoryContext } from "../components/PasswordGate";
import { customerKey, money, type Proposal, type Summary } from "../lib/catalog";
import { saveDraftMedia } from "../lib/draftMediaStorage";
import type { MediaAttachment } from "../lib/types";
const formatter = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/New_York" });
const day = (v: string) => (v ? formatter.format(new Date(v)) : "");
const label = (v: string) =>
  !v
    ? "Date unavailable"
    : new Date(v).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        timeZone: "America/New_York",
      });
const name = (s: string) => s || "Unassigned";
function groupBy<T>(items: T[], key: (x: T) => string) {
  const groups = new Map<string, T[]>();
  for (const i of items) {
    const k = key(i);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push(i);
  }
  return Array.from(groups).sort((a, b) => b[1].length - a[1].length);
}
function chart(title: string, counts: [string, number][]) {
  const max = Math.max(1, ...counts.map((c) => c[1]));
  return (
    <section className="paper">
      <h3>{title}</h3>
      {!counts.length && <p>No matching data</p>}
      {counts.map(([k, v]) => (
        <div className="barline" key={k}>
          <span title={k}>{k}</span>
          <div>
            <i style={{ width: (v / max) * 100 + "%" }} />
          </div>
          <b>{v}</b>
        </div>
      ))}
    </section>
  );
}
const weightBand = (n: number) => {
  const low = Math.floor(n * 2) / 2;
  return low.toFixed(2) + "–" + (low + 0.49).toFixed(2);
};
const total = (list: Summary[]) =>
  list.reduce((v, p) => v + p.items.reduce((a, i) => a + (i.price ?? 0), 0), 0);
function Analytics({ list }: { list: Summary[] }) {
  const items = list.flatMap((p) => p.items),
    diamonds = items.filter((i) => !i.jewelry);
  const unpriced = items.filter((i) => i.price === null).length;
  const stats = [
    ["Proposals", list.length],
    ["Customers", new Set(list.map((x) => customerKey(x.customer)).filter(Boolean)).size],
    ["Items proposed", items.length],
    ["Quoted value", money(String(total(list)))],
  ];
  const counts = <T,>(a: T[], key: (x: T) => string) =>
    groupBy(a, key).map(([k, v]): [string, number] => [k, v.length]);
  const months = counts(
    list.filter((p) => p.date),
    (p) => day(p.date).slice(0, 7),
  )
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-6);
  return (
    <>
      <div className="stats">
        {stats.map(([k, v]) => (
          <section key={k}>
            <small>{k}</small>
            <strong>{v}</strong>
          </section>
        ))}
      </div>
      <p className="small">
        Quoted value counts every proposal, including repeat quotes.{" "}
        {unpriced > 0 && unpriced + " items with missing prices, ranges or nonnumeric values excluded."}
      </p>
      <div className="charts">
        {chart("Proposals by month", months)}
        {chart(
          "By salesperson",
          counts(list, (p) => p.by || "Unassigned"),
        )}
        {chart(
          "Top diamond shapes",
          counts(
            diamonds.filter((i) => i.shape),
            (i) => i.shape.toUpperCase(),
          ).slice(0, 6),
        )}
        {chart(
          "Carat weight · diamonds",
          counts(
            diamonds.filter((i) => i.weight !== null),
            (i) => weightBand(i.weight!),
          ).sort((a, b) => parseFloat(a[0]) - parseFloat(b[0])),
        )}
      </div>
      <div className="spread">
        <h2>Recent proposals</h2>
        <Link to="/proposals">View all →</Link>
      </div>
    </>
  );
}
async function copyDraft(slug: string) {
  const response = await fetch("/api/history?slug=" + slug);
  if (!response.ok) throw Error("Could not access this proposal. Refresh and sign in again.");
  const p: Proposal = await response.json();
  const media: Record<string, MediaAttachment> = {};
  for (const [i, m] of Object.entries(p.mediaByRowIndex || {})) {
    const res = await fetch("/api/outputs/" + slug + "?media=" + i);
    if (!res.ok) throw Error("Could not copy an attachment. The original is unchanged.");
    const blob = await res.blob();
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
    media[i] = { ...m, dataUrl };
  }
  const columns = p.allColumns || p.columns;
  const hidden = columns.filter((c) => !p.columns.some((v) => v.key === c.key)).map((c) => c.key);
  const draft = {
    ...p,
    columns,
    rawColumns: columns.map((c) => c.key),
    mediaByRowIndex: undefined,
    rows: p.rows.map(({ __totalManual, ...row }) => row),
  };
  await saveDraftMedia(media);
  sessionStorage.setItem("draft", JSON.stringify(draft));
  sessionStorage.setItem("hiddenKeys", JSON.stringify(hidden));
  sessionStorage.removeItem("mediaUploadSummary");
}
export function Dashboard() {
  const { entries, loading, refresh, incomplete } = useContext(HistoryContext),
    nav = useNavigate(),
    { pathname, search } = useLocation();
  const dashboard = pathname === "/",
    customers = pathname === "/customers";
  const customer = new URLSearchParams(search).get("customer");
  const [q, query] = useState(""),
    [person, who] = useState(""),
    [start, from] = useState(""),
    [end, to] = useState(""),
    [kind, type] = useState("");
  function quickDates(mode: string) {
    const today = day(new Date().toISOString()),
      d = new Date(today);
    if (mode === "") {
      from("");
      to("");
      return;
    }
    if (mode === "week") d.setUTCDate(d.getUTCDate() - 6);
    if (mode === "month") d.setUTCDate(1);
    if (mode === "year") d.setUTCMonth(0, 1);
    from(d.toISOString().slice(0, 10));
    to(today);
  }
  const [busy, setBusy] = useState(false),
    [note, setNote] = useState(""),
    [limit, more] = useState(50);
  const filtered = useMemo(
    () =>
      entries.filter((p) => {
        const date = day(p.date),
          needle = q.trim().toLowerCase();
        return (
          (!start || date >= start) &&
          (!end || date <= end) &&
          (!person || p.by === person) &&
          (customer === null || customerKey(p.customer) === customer) &&
          (!kind || p.items.some((i) => i.jewelry === (kind === "jewelry"))) &&
          (!needle ||
            [p.customer, p.by, p.request, p.slug, ...p.items.map((i) => i.id)].some((s) =>
              s.toLowerCase().includes(needle),
            ))
        );
      }),
    [entries, q, person, start, end, customer, kind],
  );
  const groups = groupBy(filtered, (p) => customerKey(p.customer));
  async function act(action: string, p: Summary) {
    setBusy(true);
    setNote("");
    try {
      if (action === "copy") {
        await navigator.clipboard.writeText(location.origin + "/r/" + p.slug);
        setNote("Link copied for " + name(p.customer));
      }
      if (action === "duplicate") {
        await copyDraft(p.slug);
        nav("/configure");
      }
      if (
        action === "delete" &&
        confirm(
          "Permanently delete " +
            name(p.customer) +
            " · " +
            label(p.date) +
            " (" +
            p.slug +
            ")? The customer link, media and request history will be removed.",
        )
      ) {
        const r = await fetch("/api/history?slug=" + p.slug + "&confirm=" + p.slug, { method: "DELETE" });
        if (!r.ok) throw Error("Delete failed. Refresh and sign in again.");
        setNote("Proposal deleted.");
        refresh();
      }
    } catch (e) {
      setNote(e instanceof Error ? e.message : "Action failed. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="desk">
      <div className="spread">
        <div>
          <div className="eyebrow">Shivani Gems / Sales</div>
          <h1>
            {dashboard
              ? "Proposal overview"
              : customers
                ? "Customers"
                : customer !== null
                  ? name(entries.find((p) => customerKey(p.customer) === customer)?.customer || "")
                  : "Past proposals"}
          </h1>
        </div>
        {customer !== null ? (
          <Link to="/customers">All customers</Link>
        ) : (
          <button className="btn" disabled={loading} onClick={refresh}>
            Refresh
          </button>
        )}
      </div>
      <div className="filters">
        <input
          type="search"
          placeholder="Customer, request, style or stock ID"
          aria-label="Search history"
          value={q}
          onChange={(e) => query(e.target.value)}
        />
        <select aria-label="Salesperson" value={person} onChange={(e) => who(e.target.value)}>
          <option value="">All salespeople</option>
          {[...new Set(entries.map((x) => x.by).filter(Boolean))].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <select aria-label="Type" value={kind} onChange={(e) => type(e.target.value)}>
          <option value="">All proposals</option>
          <option value="diamond">With diamonds</option>
          <option value="jewelry">With jewelry</option>
        </select>
        <select aria-label="Date presets" value="pick" onChange={(e) => quickDates(e.target.value)}>
          <option value="pick" disabled>
            Date range
          </option>
          <option value="">All dates</option>
          <option value="today">Today</option>
          <option value="week">Last 7 days</option>
          <option value="month">This month</option>
          <option value="year">Year to date</option>
        </select>
        <label>
          From <input type="date" value={start} onChange={(e) => from(e.target.value)} />
        </label>
        <label>
          To <input type="date" value={end} onChange={(e) => to(e.target.value)} />
        </label>
        <button
          className="btn"
          onClick={() => {
            query("");
            who("");
            type("");
            from("");
            to("");
          }}
        >
          Clear
        </button>
      </div>
      {loading && (
        <p role="status">
          Loading proposal history… {entries.length > 0 && entries.length + " loaded. Totals are partial."}
        </p>
      )}
      {incomplete && (
        <p role="status">
          {entries.length ? "Totals include only loaded proposals." : "Proposal totals are unavailable."}
        </p>
      )}
      {((!loading && !incomplete) || entries.length > 0) && (
        <>
          {dashboard && <Analytics list={filtered} />}
          {note && (
            <p role="status" className="notice">
              {note}
            </p>
          )}
          {busy && <p>Working…</p>}
          {customers ? (
            <div className="directory">
              {groups.map(([k, list]) => (
                <Link className="paper" key={k} to={"/proposals?customer=" + encodeURIComponent(k)}>
                  <b>{name(list[0].customer)} ↗</b>
                  <p>
                    {list.length} proposals · {money(String(total(list)))} quoted
                  </p>
                  <small>Last proposal {label(list[0].date)}</small>
                </Link>
              ))}
            </div>
          ) : (
            <>
              <div className="tableWrap">
                <table>
                  <thead>
                    <tr>
                      {["Customer / Request", "Date", "Prepared by", "Items", "Quoted value", "Actions"].map(
                        (s) => (
                          <th key={s}>{s}</th>
                        ),
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.slice(0, dashboard ? 6 : limit).map((p) => (
                      <tr key={p.slug}>
                        <td className="description">
                          <b>{name(p.customer)}</b>
                          <br />
                          {p.request || p.slug}
                        </td>
                        <td>{label(p.date)}</td>
                        <td>{p.by}</td>
                        <td>{p.items.length}</td>
                        <td>
                          {p.items.some((i) => i.price !== null) ? money(String(total([p]))) : "—"}
                          {p.items.some((i) => i.price === null) && <small> *</small>}
                        </td>
                        <td className="operations">
                          <a href={"/r/" + p.slug} target="_blank" rel="noopener">
                            View ↗
                          </a>
                          <button disabled={busy} onClick={() => act("copy", p)}>
                            Copy link
                          </button>
                          <a href={"/api/outputs/pdf?slug=" + p.slug}>PDF</a>
                          <button disabled={busy} onClick={() => act("duplicate", p)}>
                            Duplicate
                          </button>
                          <button className="danger" disabled={busy} onClick={() => act("delete", p)}>
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {!dashboard && filtered.length > limit && (
                <button className="btn" onClick={() => more(limit + 50)}>
                  Load more
                </button>
              )}
              {filtered.some((p) => p.items.some((i) => i.price === null)) && (
                <p className="small">* Totals exclude missing prices and ranges.</p>
              )}
            </>
          )}
          {!filtered.length && <p>No matching proposals.</p>}
        </>
      )}
    </main>
  );
}
