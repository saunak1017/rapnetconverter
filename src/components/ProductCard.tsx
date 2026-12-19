import { useEffect, useRef, useState } from "react";
import { SupplierViewer } from "./SupplierViewer";
import type { MediaAttachment } from "../lib/types";
import type { RequestType } from "../lib/proposalRequests";
import { compact, money, cardWeight, videoSource, webLink, type Item } from "../lib/catalog";

const logos = import.meta.glob("../lab-logos/*.*", {
  query: "?url",
  import: "default",
  eager: true,
}) as Record<string, string>;
export function Lab({ lab }: { lab: string }) {
  const [failed, fail] = useState(false);
  const raw = compact(lab || "");
  const key = raw.startsWith("gcal8x") ? "gcal8x" : raw;
  const src = Object.entries(logos).find(
    ([path]) => compact(path.split("/").pop()!.split(".")[0]) === key,
  )?.[1];
  if (key === "gcal8x" && !src)
    return (
      <span className="lab special">
        <Lab lab="GCAL" />
        8X
      </span>
    );
  return lab ? (
    <span className="lab">
      {src && !failed ? <img src={src} alt={lab} onError={() => fail(true)} /> : lab}
    </span>
  ) : null;
}
export function mediaFor(item: Item, m?: MediaAttachment) {
  const v = videoSource(item.fields.video);
  const photo = (m?.mediaType === "image" ? m.dataUrl : "") || webLink(item.fields.image) || v.still;
  const clip = m?.mediaType === "video" ? m.dataUrl : "";
  return { ...v, photo, clip };
}
export function ProductMedia({ item, media }: { item: Item; media?: MediaAttachment }) {
  const { url, embed, still, direct, photo, clip } = mediaFor(item, media);
  const [visible, show] = useState(false),
    [image, swap] = useState(false),
    [failed, fail] = useState(false);
  const frame = useRef<HTMLDivElement>(null);
  const inline = direct ? url : embed || clip;
  const title = item.fields.id || "Item " + (item.index + 1);
  useEffect(() => {
    if (!frame.current || !inline) return;
    const watcher = new IntersectionObserver(([entry]) => show(entry.isIntersecting));
    watcher.observe(frame.current);
    return () => watcher.disconnect();
  }, [inline]);
  if (!photo && !inline && !url) return null;
  const showImage = photo && (image || !inline || failed);
  const externalOnly = !showImage && (!inline || failed);
  const link = url || clip;
  const canSwap = photo && inline && !failed;
  return (
    <div className="media" ref={frame}>
      {(item.fields.lab || (link && !externalOnly) || canSwap) && (
        <div className="media-tools">
          {link && !externalOnly && (
            <a className="out" href={link} target="_blank" rel="noreferrer">
              Open video ↗︎
            </a>
          )}
          {canSwap && (
            <button className="switch" onClick={() => swap(!image)}>
              {image ? "▶ Video" : "Photo"}
            </button>
          )}
          <Lab lab={item.fields.lab} />
        </div>
      )}
      <div className="media-stage">
        {showImage ? (
          <a className="photo" href={photo} target="_blank" rel="noreferrer">
            <img loading="lazy" src={photo} alt={title} />
          </a>
        ) : externalOnly ? (
          <a className="external-video" href={link} target="_blank" rel="noreferrer">
            <svg width="16" height="16" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor">
              <path d="M3 1.8v12.4L14 8z" />
            </svg>{" "}
            Open video ↗︎
          </a>
        ) : (
          visible &&
          (embed ? (
            <SupplierViewer key={embed} src={embed} title={title} onUnavailable={fail} />
          ) : (
            <video
              muted
              autoPlay
              loop
              playsInline
              controls
              src={inline}
              poster={still || undefined}
              onError={() => fail(true)}
            />
          ))
        )}
      </div>
    </div>
  );
}
export function ProductCard({
  item,
  media,
  selected,
  onPick,
  limit,
}: {
  item: Item;
  media?: MediaAttachment;
  selected?: RequestType;
  onPick?: (s: RequestType) => void;
  limit?: boolean;
}) {
  const { fields: f, extras, jewelry, index } = item;
  const { url, clip, photo } = mediaFor(item, media);
  const label = f.id || "Item " + (index + 1);
  const grades = [
    ["Cut", f.cut],
    ["Pol", f.pol],
    ["Sym", f.sym],
    ["Fluo", f.fluo],
  ].filter(([, v]) => v);
  const quality = [f.color, f.clarity, f.quality].filter(Boolean).join(" / ");
  return (
    <article className={"product" + (selected ? " selected" : "")}>
      <ProductMedia item={item} media={media} />
      <div className="spec">
        {!url && !photo && !clip && <Lab lab={f.lab} />}
        <div className="pair identity">
          <b>{label}</b>
          {f.weight && <strong>{cardWeight(f.weight, jewelry || !!f.cttw)}</strong>}
        </div>
        <div className="pair quality">
          <span>{[f.category, f.shape].filter(Boolean).join(" · ")}</span>
          <b>{[f.metal, quality].filter(Boolean).join(" · ")}</b>
        </div>
        {(f.measurements || f.ratio) && (
          <div className="pair measure">
            <span>{f.measurements}</span>
            {f.ratio && <span>Ratio {f.ratio}</span>}
          </div>
        )}
        {!!grades.length && (
          <div className="grades">
            {grades.map(([k, v]) => (
              <span key={k}>
                {k} <b>{v}</b>
              </span>
            ))}
          </div>
        )}
        {!!extras.length && (
          <details>
            <summary>More details</summary>
            {extras.map(([k, v], i) => (
              <div className="pair measure" key={i}>
                <span>{k}</span>
                <b>{v}</b>
              </div>
            ))}
          </details>
        )}
        <div className="bottom">
          {(f.per || f.total) && (
            <div className="pair price">
              <span>{f.per && money(f.per) + " /ct"}</span>
              <strong>{f.total && money(f.total)}</strong>
            </div>
          )}
          <div className="choices">
            {(["hold", "memo", "buy"] as const).map((s, i) => (
              <button
                key={s}
                aria-pressed={selected === s}
                disabled={!onPick || (!selected && limit)}
                onClick={() => onPick?.(s)}
              >
                {selected === s ? "✓ " : ""}
                {["Request Hold", "Request Memo", "Buy"][i]}
              </button>
            ))}
          </div>
        </div>
      </div>
    </article>
  );
}
