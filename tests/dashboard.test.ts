import assert from "node:assert/strict";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { session, type StaffEnv } from "../server/staff";
import { onRequest as history } from "../functions/api/history";
import { onRequestGet as inbox } from "../functions/api/inbox";

const origin = "https://staff.example";
async function login(config: Partial<StaffEnv>) {
  const db = new DatabaseSync(":memory:");
  db.exec(readFileSync(new URL("../migrations/0001_init.sql", import.meta.url), "utf8"));
  const env = {
    ...config,
    DB: {
      prepare(sql: string) {
        let args: any[] = [];
        return {
          bind(...values: any[]) {
            args = values;
            return this;
          },
          async first() {
            return db.prepare(sql).get(...args) ?? null;
          },
          async run() {
            return db.prepare(sql).run(...args);
          },
          async all() {
            return { results: db.prepare(sql).all(...args) };
          },
        };
      },
    } as unknown as D1Database,
  };
  const response = await session(
    new Request(origin + "/api/session", {
      method: "POST",
      headers: { origin, "content-type": "application/json" },
      body: JSON.stringify({ password: "teststaff" }),
    }),
    env,
  );
  assert.equal(response.status, 200);
  const cookie = response.headers.get("set-cookie")!.split(";")[0];
  const context = (path: string) =>
    ({ env, request: new Request(origin + path, { headers: { cookie } }) }) as any;
  return { db, context };
}

test("staff history pages backwards across inline photos, invalid JSON and legacy dates without duplicates", async () => {
  const { db, context } = await login({ app_password: "teststaff" });
  const add = db.prepare("INSERT INTO rapnet_outputs VALUES (?,?,?,?)");
  for (let n = 1; n <= 88; n++) {
    add.run(
      String(n),
      "record-" + n,
      n === 1 ? "unknown" : "1700000000",
      n === 45
        ? "malformed"
        : JSON.stringify({
            columns: [{ key: "Stock ID", label: "Stock ID" }],
            rows: [{ "Stock ID": "A" + n, Supplier: "hidden-supplier" }],
            mediaByRowIndex: n === 87 ? { "0": "inline-media" + "x".repeat(600000) } : {},
          }),
    );
  }
  const entries: any[] = [],
    skipped: string[] = [];
  let before: number | null = Number.MAX_SAFE_INTEGER;
  for (let i = 0; i < 10 && before !== null; i++) {
    const res = await history(context("/api/history?before=" + before));
    assert.equal(res.status, 200);
    const page: any = await res.json();
    assert.doesNotMatch(JSON.stringify(page), /hidden-supplier|inline-media/);
    entries.push(...page.history);
    skipped.push(...page.skipped);
    before = page.before;
  }
  assert.equal(before, null);
  assert.equal(entries.length, 87);
  assert.equal(new Set(entries.map((x) => x.slug)).size, 87);
  assert.equal(entries[0].slug, "record-88");
  assert.equal(entries[0].date, "2023-11-14T22:13:20.000Z");
  assert.equal(entries.at(-1).date, "");
  assert.deepEqual(skipped, ["record-45"]);
  db.close();
});

test("a creation-only session cannot access the inbox or history", async () => {
  const { db, context } = await login({ VITE_APP_PASSWORD: "teststaff" });
  assert.equal((await history(context("/api/history"))).status, 401);
  assert.equal((await inbox(context("/api/inbox"))).status, 401);
  db.close();
});
