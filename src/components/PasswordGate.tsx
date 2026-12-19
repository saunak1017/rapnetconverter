import { ThemeToggle } from "./ThemeToggle";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Link, NavLink, Outlet } from "react-router-dom";
import type { Summary } from "../lib/catalog";
export const HistoryContext = createContext({
  entries: [] as Summary[],
  loading: false,
  refresh: () => {},
  enabled: false,
  incomplete: false,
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

      let before: number | null = Number.MAX_SAFE_INTEGER;
      const skipped: string[] = [],
        all: Summary[] = [];
      while (before !== null && !controller.signal.aborted) {
        let page: { history: Summary[]; skipped: string[]; before: number | null } | undefined;
        for (const single of [false, true]) {
          const timeout = setTimeout(() => controller.abort("timeout"), 25000);
          try {
            const r = await fetch("/api/history?before=" + before + (single ? "&single=1" : ""), {
              signal: controller.signal,
              cache: "no-store",
            });
            if (r.status === 401) {
              save([]);
              status("login");
              return;
            }
            if (!r.ok) {
              if (!single) continue;
              throw Error(
                "History is incomplete (HTTP " + r.status + "). Check the production D1 database binding.",
              );
            }
            page = (await r.json()) as NonNullable<typeof page>;
            break;
          } catch (error) {
            if (single || controller.signal.aborted) throw error;
          } finally {
            clearTimeout(timeout);
          }
        }
        if (
          !page ||
          !Array.isArray(page.history) ||
          (page.before !== null && (!Number.isSafeInteger(page.before) || page.before >= before))
        )
          throw Error("Invalid history response. Reload the site.");
        all.push(...page.history);
        skipped.push(...page.skipped);
        before = page.before;
        if (!controller.signal.aborted) save([...all].sort((a, b) => b.date.localeCompare(a.date)));
      }
      if (!controller.signal.aborted && skipped.length)
        fail("Unreadable proposal records skipped — " + skipped.join(", "));
    }
    read()
      .catch((e) => {
        if (controller.signal.reason === "timeout") {
          fail("History timed out. Loaded proposals are still available.");
          busy(false);
        } else if (!controller.signal.aborted)
          fail(e instanceof Error ? e.message : "History could not load. Refresh to retry.");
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
          <div className="spread">
            <img src="/company-logo.PNG" alt="Shivani Gems" />
            <ThemeToggle />
          </div>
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
      value={{
        entries,
        loading,
        refresh: () => update((x) => x + 1),
        enabled: state === "staff",
        incomplete: Boolean(error),
      }}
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
            <NavLink to="/requests">Requests</NavLink>
          </>
        )}
        <Link className="btn primary" to="/new">
          + New proposal
        </Link>
        <ThemeToggle />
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
