import { useEffect, useRef, useState } from "react";
import { viewerLayout } from "../lib/catalog";

// An iframe lays out a web page. object-fit can't scale its contents.
// Give the player its own viewport and scale both axes by the same amount.
export function SupplierViewer({
  src,
  title,
  onUnavailable,
}: {
  src: string;
  title: string;
  onUnavailable: (failed: boolean) => void;
}) {
  const [layout] = useState(() => viewerLayout(src));
  const [height, setHeight] = useState(layout.height);
  const [ready, setReady] = useState(!layout.metadata);
  const stage = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0);

  useEffect(() => {
    const observer = new ResizeObserver(([{ contentRect }]) => {
      setScale(Math.min(contentRect.width / layout.width, contentRect.height / height, 1));
    });
    observer.observe(stage.current!);
    return () => observer.disconnect();
  }, [layout, height]);

  useEffect(() => {
    if (!layout.firstFrame) return;
    const frame = new Image();
    frame.referrerPolicy = "no-referrer";
    frame.onload = () => {
      // RapNet renders a 400px canvas plus a 50px control strip.
      if (frame.naturalWidth && frame.naturalHeight)
        setHeight(Math.ceil((400 * frame.naturalHeight) / frame.naturalWidth) + 56);
    };
    frame.src = layout.firstFrame;
    return () => {
      frame.onload = null;
    };
  }, [layout]);

  useEffect(() => {
    if (!layout.metadata) return;
    // Diamond Asset's outer page loads successfully even when its media server is down.
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    let active = true;
    fetch(layout.metadata, { signal: controller.signal, referrerPolicy: "no-referrer", credentials: "omit" })
      .then(async (response) => {
        if (!response.ok || !(await response.json())) throw Error();
        if (active) setReady(true);
      })
      .catch(() => {
        if (active) onUnavailable(true);
      })
      .finally(() => clearTimeout(timeout));
    return () => {
      active = false;
      clearTimeout(timeout);
      controller.abort();
    };
  }, [layout, onUnavailable]);

  return (
    <div ref={stage} className="supplier-stage">
      {!ready ? (
        <span>Loading video…</span>
      ) : (
        scale > 0 && (
          <iframe
            title={"Video for " + title}
            src={layout.src}
            style={{ width: layout.width, height, transform: "translate(-50%, -50%) scale(" + scale + ")" }}
            allow="autoplay; fullscreen"
            referrerPolicy="no-referrer"
            sandbox="allow-scripts allow-same-origin"
            allowFullScreen
          />
        )
      )}
    </div>
  );
}
