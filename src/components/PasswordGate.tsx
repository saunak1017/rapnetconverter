import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Link, NavLink, Outlet } from "react-router-dom";
import type { Summary } from "../lib/catalog";
export const HistoryContext = createContext({
  entries: [] as Summary[],
  loading: false,
  refresh: () => {},
  enabled: false,
});
export function PasswordGate() {
  const [state, status] = useState<"checking" | "login" | "legacy" | "staff">("checking");
  const [error, fail] = useState(""),
    [password, setPassword] = useState("");
  const [entries, save] = useState<Summary[]>([]),
    [version, update] = useState(0),
    [loading, busy] = useState(false);
  async function session(method: string) {
    fail("");
    try {
      const response = await fetch("/api/session", {
        method,
        headers: { "Content-Type": "application/json" },
        body: method === "POST" ? JSON.stringify({ password }) : undefined,
      });
      const data = (await response.json()) as { ok: boolean; history: boolean; error?: string };
      if (method === "DELETE" && !response.ok) throw Error();
      if (method === "DELETE") {
        sessionStorage.clear();
        save([]);
        location.replace("/");
        return;
      }
      status(data.ok ? (data.history ? "staff" : "legacy") : "login");
      if (data.error) fail(data.error);
      setPassword("");
    } catch {
      fail("Could not reach the sign-in service. Please retry.");
      if (method !== "DELETE") status("login");
    }
  }
  useEffect(() => {
    void session("GET");
  }, []);
  useEffect(() => {
    if (state !== "staff") return;
    const controller = new AbortController();
    async function read() {
      busy(true);
      fail("");
      let after = 0,
        skipped = 0;
      const all: Summary[] = [];
      do {
        const r = await fetch("/api/history?after=" + after, { signal: controller.signal });
        if (r.status === 401) {
          status("login");
          return;
        }
        if (!r.ok) throw Error();
        const page = (await r.json()) as { history: Summary[]; skipped: string[]; after: number };
        all.push(...page.history);
        skipped += page.skipped.length;
        after = page.after;
      } while (after);
      if (!controller.signal.aborted) {
        save(all.sort((a, b) => b.date.localeCompare(a.date)));
        if (skipped) fail(skipped + " unreadable proposals excluded from history.");
      }
    }
    read()
      .catch(() => {
        if (!controller.signal.aborted) fail("History could not load. Refresh to retry.");
      })
      .finally(() => {
        if (!controller.signal.aborted) busy(false);
      });
    return () => controller.abort();
  }, [state, version]);
  if (state === "checking") return <main className="container">Checking staff access…</main>;
  if (state === "login")
    return (
      <main className="signin">
        <form
          className="card"
          onSubmit={(e) => {
            e.preventDefault();
            void session("POST");
          }}
        >
          <img src="/company-logo.PNG" alt="Shivani Gems" />
          <h1>Proposal desk</h1>
          <label>
            Staff password
            <input
              required
              className="input"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          {error && <p role="alert">{error}</p>}
          <button className="btn primary">Sign in</button>
        </form>
      </main>
    );
  return (
    <HistoryContext.Provider
      value={{ entries, loading, refresh: () => update((x) => x + 1), enabled: state === "staff" }}
    >
      <nav className="staffnav">
        <Link to="/">
          <img src="/company-logo.PNG" alt="Shivani Gems" />
        </Link>
        {state === "staff" && (
          <>
            <NavLink to="/" end>
              Dashboard
            </NavLink>
            <NavLink to="/proposals">Proposals</NavLink>
            <NavLink to="/customers">Customers</NavLink>
          </>
        )}
        <Link className="btn primary" to="/new">
          + New proposal
        </Link>
        <button className="btn" onClick={() => session("DELETE")}>
          Sign out
        </button>
      </nav>
      {state === "legacy" && (
        <p className="notice">
          History is locked. Set a new APP_PASSWORD secret in Cloudflare Pages and redeploy to enable the
          dashboard.
        </p>
      )}
      {error && (
        <p role="alert" className="notice">
          {error} <button onClick={() => update((x) => x + 1)}>Retry</button>
        </p>
      )}
      <Outlet />
    </HistoryContext.Provider>
  );
}
export function StaffHome({ children }: { children: ReactNode }) {
  const { enabled } = useContext(HistoryContext);
  return enabled ? (
    <>{children}</>
  ) : (
    <p className="notice">
      <Link to="/new">Create a proposal →</Link>
    </p>
  );
}
