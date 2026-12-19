import { ThemeToggle } from "../components/ThemeToggle";
import { Fragment, useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { ProposalRequestDialog } from "../components/ProposalRequestDialog";
import { ProductCard, ProductMedia, mediaFor } from "../components/ProductCard";
import { getRequestColumns, type RequestType, type StoneSelection } from "../lib/proposalRequests";
import { itemFor, ordered, role, money, type Proposal } from "../lib/catalog";
export function PublicPage() {
  const { slug } = useParams();
  return <Gallery key={slug} slug={slug!} />;
}
function Gallery({ slug }: { slug: string }) {
  const [proposal, set] = useState<Proposal>(),
    [error, fail] = useState(false),
    [list, view] = useState(false),
    [sort, order] = useState("");
  const [selected, save] = useState<Record<number, StoneSelection>>({}),
    [review, open] = useState(false),
    [sent, success] = useState("");
  const [expanded, expand] = useState(-1),
    [pdf, setPdf] = useState("");
  useEffect(() => {
    const abort = new AbortController();
    fetch("/api/outputs/" + encodeURIComponent(slug), { signal: abort.signal })
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json() as Promise<Proposal>;
      })
      .then(set)
      .catch(() => {
        if (!abort.signal.aborted) fail(true);
      });
    return () => abort.abort();
  }, [slug]);
  const items = useMemo(
    () => proposal?.rows.map((row, i) => itemFor(proposal.columns, row, i, proposal.layout)) || [],
    [proposal],
  );
  const sorted = useMemo(() => ordered(items, sort), [items, sort]);
  const requestCols = useMemo(
    () => getRequestColumns(proposal?.columns || [], proposal?.rows || []),
    [proposal],
  );
  if (!proposal)
    return (
      <main className="container">
        {error ? "This proposal is unavailable. Please contact Shivani Gems." : "Loading your selection…"}
      </main>
    );
  const { columns, rows, preparedFor, request, preparer, mediaByRowIndex: media } = proposal;
  const specs = columns.filter((c) => !["image", "video"].includes(role(c)));
  const allLinks =
    items.some((i) => mediaFor(i, media?.[i.index]).url) &&
    items.every((i) => {
      const v = mediaFor(i, media?.[i.index]);
      return v.url || (!v.clip && !v.photo);
    });
  const count = Object.keys(selected).length;
  function choose(i: number, type?: RequestType) {
    success("");
    save((current) => {
      const next = { ...current };
      if (!type || current[i]?.type === type) delete next[i];
      else if (current[i] || Object.keys(current).length < 100)
        next[i] = { type, comments: current[i]?.comments || "" };
      return next;
    });
  }
  async function download() {
    const name = prompt("Name your PDF file", preparedFor || "Proposal");
    if (name === null) return;
    setPdf("Preparing PDF…");
    try {
      const r = await fetch("/api/outputs/pdf?slug=" + encodeURIComponent(slug));
      if (!r.ok) throw Error();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(await r.blob());
      a.download = (name.trim() || "Proposal") + ".pdf";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
      setPdf("");
    } catch {
      setPdf("Could not prepare PDF. Please try again.");
    }
  }
  return (
    <main className="gallery">
      <header>
        <img src="/company-logo.PNG" alt="Shivani Gems" />
        <div className="contact">
          <a href={"mailto:" + preparer.email}>{preparer.email}</a>
          <br />
          212-593-2750 · Ext. {preparer.ext}
        </div>
        <ThemeToggle />
      </header>
      <section className="intro">
        <div>
          <div className="eyebrow">Prepared for</div>
          <h1>{preparedFor || "Your selection"}</h1>
          {request && <p>{request}</p>}
        </div>
        <div>
          <button className="btn" onClick={download}>
            ↓ Download PDF
          </button>
          {pdf && <p role="status">{pdf}</p>}
        </div>
      </section>
      <div className="tools">
        <div className="segmented">
          <button aria-pressed={!list} onClick={() => view(false)}>
            ▦ Cards
          </button>
          <button aria-pressed={list} onClick={() => view(true)}>
            ☰ List
          </button>
        </div>
        <small>
          {rows.length} {rows.length === 1 ? "item" : "items"}
        </small>
        <select aria-label="Sort items" value={sort} onChange={(e) => order(e.target.value)}>
          <option value="">Original order</option>
          {Object.entries({ total: "Price", weight: "Carat weight", per: "$/ct" }).map(
            ([k, v]) =>
              items.some((i) => i.fields[k]) && (
                <Fragment key={k}>
                  <option value={k + "-asc"}>{v} · Low to high</option>
                  <option value={k + "-desc"}>{v} · High to low</option>
                </Fragment>
              ),
          )}
        </select>
      </div>
      {sent && (
        <p className="notice" role="status">
          {sent}
        </p>
      )}
      {!list ? (
        <section className="products">
          {sorted.map((item) => (
            <ProductCard
              key={item.index}
              item={item}
              media={media?.[item.index]}
              selected={selected[item.index]?.type}
              limit={count >= 100}
              onPick={(s) => choose(item.index, s)}
            />
          ))}
        </section>
      ) : (
        <div className="tableWrap">
          <table>
            <thead>
              <tr>
                <th>Memo/Hold</th>
                {specs.map((c) => (
                  <th key={c.key}>{c.label}</th>
                ))}
                <th>{allLinks ? "Video Link" : "Image / Video"}</th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((item) => {
                const i = item.index,
                  m = media?.[i],
                  v = mediaFor(item, m),
                  id = item.fields.id || "Item " + (i + 1);
                return (
                  <Fragment key={i}>
                    <tr>
                      <td className="request-selection-cell">
                        <input
                          aria-label={"Select " + id}
                          type="checkbox"
                          checked={!!selected[i]}
                          disabled={!selected[i] && count >= 100}
                          onChange={(e) => choose(i, e.target.checked ? "memo" : undefined)}
                        />
                        {selected[i]?.type.toUpperCase()}
                      </td>
                      {specs.map((c) => {
                        const value = String(rows[i][c.key] ?? "");
                        return (
                          <td key={c.key}>{["per", "total"].includes(role(c)) ? money(value) : value}</td>
                        );
                      })}
                      <td>
                        {v.url && (
                          <a href={v.url} target="_blank" rel="noreferrer">
                            {id} Video
                          </a>
                        )}
                        {(v.clip || v.photo) && (
                          <button className="btn" onClick={() => expand(expanded === i ? -1 : i)}>
                            {expanded === i ? "Hide" : v.clip ? "View Video" : "View Image"}
                          </button>
                        )}
                      </td>
                    </tr>
                    {expanded === i && (
                      <tr>
                        <td colSpan={specs.length + 2}>
                          <div className="expanded">
                            <ProductMedia
                              item={{ ...item, fields: { ...item.fields, video: "", image: v.photo } }}
                              media={m}
                            />
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {!!count && (
        <div className="selection">
          <strong>
            {count} selected{count === 100 ? " · Limit reached" : ""}
          </strong>
          <button onClick={() => open(true)}>Review &amp; submit →</button>
        </div>
      )}
      <ProposalRequestDialog
        open={review}
        slug={slug}
        customerName={preparedFor}
        rows={rows}
        columns={requestCols}
        selections={selected}
        onClose={() => open(false)}
        onChange={(i, x) => save({ ...selected, [i]: x })}
        onSent={(savedOnly) => {
          open(false);
          save({});
          success(
            savedOnly
              ? "Request saved for Shivani Gems. Email notification is unconfirmed. For urgent requests, please contact " +
                  preparer.email +
                  "."
              : "Request submitted. Shivani Gems will follow up to confirm availability.",
          );
          window.scrollTo(0, 0);
        }}
      />
      <footer>Shivani Gems Inc. · 589 5th Ave, Suite 1107, New York, NY 10017</footer>
    </main>
  );
}
