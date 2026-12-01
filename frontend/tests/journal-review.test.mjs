import test from "node:test";
import assert from "node:assert/strict";
import { createJournalReview } from "../src/review/journal-review.js";
function fixture({
  leak = false,
  offline = false,
  missingWitness = false,
} = {}) {
  const rows = [];
  const clients = [];
  const calls = [];
  const makeClient = (alias) => {
    let user = null;
    const client = {
      auth: {
        async signInWithPassword({ email }) {
          user = { id: email };
          return { data: { user }, error: null };
        },
        async getUser() {
          return { data: { user }, error: null };
        },
        async signOut() {
          user = null;
          return { error: null };
        },
      },
      from(table) {
        let op = "select",
          value,
          filters = [];
        const query = {
          select() {
            return query;
          },
          insert(v) {
            op = "insert";
            value = v;
            return query;
          },
          update(v) {
            op = "update";
            value = v;
            return query;
          },
          eq(k, v) {
            filters.push((r) => String(r[k]) === String(v));
            return query;
          },
          in(k, vs) {
            filters.push((r) => vs.map(String).includes(String(r[k])));
            return query;
          },
          gte(k, v) {
            filters.push((r) => r[k] >= v);
            return query;
          },
          lte(k, v) {
            filters.push((r) => r[k] <= v);
            return query;
          },
          order() {
            return query;
          },
          async single() {
            const r = execute();
            return { ...r, data: r.data?.[0] || null };
          },
          async maybeSingle() {
            return query.single();
          },
          then(resolve, reject) {
            return Promise.resolve(execute()).then(resolve, reject);
          },
        };
        function execute() {
          calls.push({
            alias,
            op,
            table,
            keys: value ? Object.keys(value) : [],
          });
          if (offline && !user) return { data: null, error: { code: "08006" } };
          if (!user) return { data: null, error: { code: "42501" } };
          const visible = rows.filter(
            (r) =>
              filters.every((f) => f(r)) && (leak || r.user_id === user.id),
          );
          if (op === "insert") {
            const row = { ...value, id: String(rows.length + 1) };
            rows.push(row);
            return { data: [row], error: null };
          }
          if (op === "update") {
            visible.forEach((r) => Object.assign(r, value));
            return { data: visible, error: null };
          }
          if (missingWitness && filters.length === 1)
            return { data: [], error: null };
          return { data: visible, error: null };
        }
        return query;
      },
      privateAccessToken: "must-not-export",
    };
    clients.push(client);
    return client;
  };
  const review = createJournalReview({
    makeClient,
    runId: "unit-test",
    now: () => new Date("2026-12-02T04:00:00Z"),
  });
  return { review, rows, calls, clients };
}
async function setupBoth(review) {
  await review.login("A", "owner-A", "private-password-A");
  await review.login("B", "owner-B", "private-password-B");
  for (const alias of ["A", "B"]) {
    await review.create(alias);
    await review.read(alias);
    await review.update(alias, { mood: "開心", text: `${alias} 已修改` });
  }
}
test("two actors can personally create/read/update; real raw RLS probes cover both directions and anonymous", async () => {
  const { review, rows, calls } = fixture();
  await setupBoth(review);
  await review.checkIsolation();
  assert.equal(
    review.snapshot().results.filter((r) => r.status === "pass").length,
    11,
  );
  assert.equal(rows.length, 2);
  assert.equal(rows[0].content, "[PR4-unit-test] A 已修改");
  assert.equal(rows[1].content, "[PR4-unit-test] B 已修改");
  assert.ok(calls.some((c) => c.alias === "A" && c.op === "update"));
  assert.ok(calls.some((c) => c.alias === "B" && c.op === "update"));
  const report = JSON.stringify(review.report());
  for (const forbidden of [
    "private-password",
    "must-not-export",
    "owner-A",
    "owner-B",
  ])
    assert.ok(!report.includes(forbidden));
  assert.equal(review.report().notVerified.length, 3);
});
test("intentionally relaxed RLS fails cross-read and cross-update rather than reporting success", async () => {
  const { review, rows } = fixture({ leak: true });
  await setupBoth(review);
  await review.checkIsolation();
  for (const r of review
    .snapshot()
    .results.filter((r) => r.id.startsWith("cross-")))
    assert.equal(r.status, "fail", r.id);
  assert.equal(rows[0].content, "[PR4-unit-test] A 已修改");
  assert.equal(rows[1].content, "[PR4-unit-test] B 已修改");
});
test("empty database cannot produce a passing isolation result; duplicate actors are rejected", async () => {
  const { review } = fixture();
  await assert.rejects(() => review.checkIsolation(), /先登入/);
  await review.login("A", "same-owner", "private");
  await assert.rejects(
    () => review.login("B", "same-owner", "private"),
    /不同/,
  );
  assert.equal(review.snapshot().slots[1].loggedIn, false);
  assert.ok(review.snapshot().results.every((r) => r.status === "pending"));
});
test("missing owner witness and offline requests never become successful security tests", async () => {
  const missing = fixture({ missingWitness: true });
  await missing.review.login("A", "A", "private");
  await missing.review.login("B", "B", "private");
  await missing.review.create("A");
  await missing.review.create("B");
  await assert.rejects(() => missing.review.checkIsolation(), /無法確認/);
  assert.ok(
    missing.review
      .snapshot()
      .results.filter((r) => r.id.startsWith("cross-"))
      .every((r) => r.status === "pending"),
  );
  const offline = fixture({ offline: true });
  await setupBoth(offline.review);
  await offline.review.checkIsolation();
  assert.equal(
    offline.review.snapshot().results.find((r) => r.id === "anonymous").status,
    "blocked",
  );
});
test("test date avoids existing journals and logout invalidates dependent results", async () => {
  const { review, rows } = fixture();
  rows.push({
    id: "prior",
    user_id: "owner-A",
    entry_date: "2099-01-01",
    mood: "existing",
    content: "Keep this original",
  });
  await setupBoth(review);
  await review.checkIsolation();
  assert.equal(rows[0].content, "Keep this original");
  assert.equal(review.snapshot().slots[0].fixture.entryDate, "2099-01-02");
  await review.logout("A");
  assert.equal(review.snapshot().slots[0].loggedIn, false);
  assert.ok(
    review
      .snapshot()
      .results.filter((r) => r.id.startsWith("cross-") || r.id === "anonymous")
      .every((r) => r.status === "pending"),
  );
});

test("rerunning isolation after a fixture disappears clears earlier success results", async () => {
  const { review, rows } = fixture();
  await setupBoth(review);
  await review.checkIsolation();
  assert.equal(
    review.snapshot().results.filter((r) => r.status === "pass").length,
    11,
  );
  rows.splice(1, 1);
  await assert.rejects(() => review.checkIsolation(), /無法確認/);
  assert.ok(
    review
      .snapshot()
      .results.filter((r) => r.id.startsWith("cross-") || r.id === "anonymous")
      .every((r) => r.status === "pending"),
  );
});
