import { HistoryContext } from "../components/PasswordGate";
import { customerKey, type Layout } from "../lib/catalog";
import { useContext, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import type { DraftState, ColumnDef } from "../lib/types";
import { ColumnPicker } from "../components/ColumnPicker";
import { PreparerSelect } from "../components/PreparerSelect";
import { clearDraftMedia } from "../lib/draftMediaStorage";

function loadDraft(): DraftState | null {
  const raw = sessionStorage.getItem("draft");
  return raw ? (JSON.parse(raw) as DraftState) : null;
}

function loadMediaSummary(): {
  selectedCount: number;
  matchedCount: number;
  unmatchedNames: string[];
} | null {
  const raw = sessionStorage.getItem("mediaUploadSummary");
  return raw ? JSON.parse(raw) : null;
}

export function ConfigurePage() {
  const nav = useNavigate();
  const { entries } = useContext(HistoryContext);
  const names = [
    ...new Map(entries.filter((p) => p.customer).map((p) => [customerKey(p.customer), p.customer])).values(),
  ];
  const [draft, setDraft] = useState<DraftState | null>(null);
  const [mediaSummary, setMediaSummary] = useState<ReturnType<typeof loadMediaSummary>>(null);

  const [hiddenKeys, setHiddenKeysState] = useState<Set<string>>(new Set());

  useEffect(() => {
    const d = loadDraft();
    if (!d) {
      nav("/new", { replace: true });
      return;
    }
    setDraft(d);
    setMediaSummary(loadMediaSummary());

    const hk = sessionStorage.getItem("hiddenKeys");
    if (hk) setHiddenKeysState(new Set(JSON.parse(hk) as string[]));
  }, [nav]);

  const visibleColumns = useMemo(() => {
    if (!draft) return [];
    return draft.columns.filter((c) => !hiddenKeys.has(c.key));
  }, [draft, hiddenKeys]);

  function setHiddenKeys(next: Set<string>) {
    setHiddenKeysState(next);
    sessionStorage.setItem("hiddenKeys", JSON.stringify(Array.from(next)));
  }

  if (!draft) return null;

  return (
    <div className="container">
      <div className="card">
        <div className="h1">Configure Output</div>
        <p className="p">
          Reorder columns, rename display labels, hide anything you don’t want, and fill the header fields.
        </p>

        <div className="row">
          <div className="col">
            <ColumnPicker
              columns={draft.columns}
              hiddenKeys={hiddenKeys}
              setHiddenKeys={setHiddenKeys}
              setColumns={(cols: ColumnDef[]) => {
                const next = { ...draft, columns: cols };
                setDraft(next);
                sessionStorage.setItem("draft", JSON.stringify(next));
              }}
            />
          </div>

          <div className="col">
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div>
                <div className="small" style={{ marginBottom: 8 }}>
                  Prepared For
                </div>
                <input
                  className="input"
                  value={draft.preparedFor}
                  autoComplete="off"
                  onChange={(e) => {
                    const next = { ...draft, preparedFor: e.target.value };
                    setDraft(next);
                    sessionStorage.setItem("draft", JSON.stringify(next));
                  }}
                  list="customers"
                  placeholder="Client / company name…"
                />
              </div>

              <div>
                <datalist id="customers">
                  {names.map((n) => (
                    <option value={n} key={n} />
                  ))}
                </datalist>
                <label>
                  Card layout
                  <select
                    value={draft.layout || "auto"}
                    onChange={(e) => {
                      const next = { ...draft, layout: e.target.value as Layout };
                      setDraft(next);
                      sessionStorage.setItem("draft", JSON.stringify(next));
                    }}
                  >
                    <option value="auto">Automatic</option>
                    <option value="diamond">Diamonds</option>
                    <option value="jewelry">Jewelry</option>
                    <option value="general">General</option>
                  </select>
                </label>
                <div className="small" style={{ marginBottom: 8 }}>
                  Request
                </div>
                <textarea
                  value={draft.request}
                  onChange={(e) => {
                    const next = { ...draft, request: e.target.value };
                    setDraft(next);
                    sessionStorage.setItem("draft", JSON.stringify(next));
                  }}
                  placeholder="e.g., 2.00–3.00ct ovals, G/H VS…"
                />
              </div>

              <PreparerSelect
                value={draft.preparer}
                onChange={(p) => {
                  const next = { ...draft, preparer: p };
                  setDraft(next);
                  sessionStorage.setItem("draft", JSON.stringify(next));
                }}
              />

              <div className="badge">
                {draft.rows.length} items • {visibleColumns.length} columns visible
              </div>

              {mediaSummary && mediaSummary.selectedCount > 0 && (
                <div className="small">
                  Media matched: {mediaSummary.matchedCount} of {mediaSummary.selectedCount}
                  {mediaSummary.unmatchedNames.length > 0 && (
                    <>
                      <br />
                      Unmatched: {mediaSummary.unmatchedNames.slice(0, 5).join(", ")}
                      {mediaSummary.unmatchedNames.length > 5 ? "…" : ""}
                    </>
                  )}
                </div>
              )}

              <div style={{ display: "flex", gap: 10 }}>
                <button
                  className="btn"
                  onClick={() => {
                    void clearDraftMedia();
                    nav("/new", { replace: true });
                  }}
                >
                  Start over
                </button>
                <button
                  className="btn primary"
                  onClick={() => {
                    if (!visibleColumns.length) {
                      alert("Choose at least one visible column.");
                      return;
                    }
                    if (!draft.preparer) {
                      alert("Please select who prepared it (name dropdown).");
                      return;
                    }
                    nav("/edit");
                  }}
                >
                  Continue to Edit Table →
                </button>
              </div>

              <div className="small">“Vendor Stock Number” will display as “Stock ID” automatically.</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
