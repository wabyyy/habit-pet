import test from "node:test";
import assert from "node:assert/strict";
import {
  JournalError,
  createSupabaseJournalService,
  mapDatabaseJournal,
  normalizeJournal,
} from "../src/services/journal-service.js";

const row = {
  id: 12,
  user_id: "owner-a",
  entry_date: "2026-11-30",
  mood: "平靜",
  content: "完成今天的小目標。",
};

function fake({ user = { id: "owner-a" }, rows = [row], writeRow = row } = {}) {
  const calls = [];
  const result = () => ({ data: rows, error: null });
  function query(table) {
    const chain = {
      select(columns) {
        calls.push({ operation: "select", table, columns });
        return chain;
      },
      insert(value) {
        calls.push({ operation: "insert", table, value });
        return chain;
      },
      update(value) {
        calls.push({ operation: "update", table, value });
        return chain;
      },
      eq(column, value) {
        calls.push({ operation: "eq", table, column, value });
        return chain;
      },
      gte(column, value) {
        calls.push({ operation: "gte", table, column, value });
        return chain;
      },
      lte(column, value) {
        calls.push({ operation: "lte", table, column, value });
        return chain;
      },
      order(column, options) {
        calls.push({ operation: "order", table, column, options });
        return chain;
      },
      async single() {
        return { data: writeRow, error: null };
      },
      async maybeSingle() {
        return { data: writeRow, error: null };
      },
      then(resolve) {
        return Promise.resolve(result()).then(resolve);
      },
    };
    return chain;
  }
  return {
    calls,
    auth: {
      async getUser() {
        return { data: { user }, error: null };
      },
    },
    from: query,
  };
}

test("validates and trims journal date, mood and content", () => {
  assert.deepEqual(
    normalizeJournal({
      entryDate: "2026-11-30",
      mood: "  平靜 ",
      content: "  完成今天的小目標。 ",
    }),
    {
      entryDate: "2026-11-30",
      mood: "平靜",
      content: "完成今天的小目標。",
    },
  );
  for (const input of [
    { entryDate: "2026-02-30", mood: "好", content: "內容" },
    { entryDate: "2026-11-30", mood: "", content: "內容" },
    { entryDate: "2026-11-30", mood: "好", content: "   " },
  ]) {
    assert.throws(() => normalizeJournal(input), JournalError);
  }
});

test("maps database names without exposing user_id", () => {
  assert.deepEqual(mapDatabaseJournal(row), {
    id: "12",
    entryDate: "2026-11-30",
    mood: "平靜",
    content: "完成今天的小目標。",
  });
});

test("journal length counts Unicode code points like PostgreSQL", () => {
  const input = {
    entryDate: "2026-11-30",
    mood: "🙂".repeat(32),
    content: "內容",
  };
  assert.equal(normalizeJournal(input).mood, input.mood);
  assert.throws(
    () => normalizeJournal({ ...input, mood: input.mood + "🙂" }),
    JournalError,
  );
});

test("requires authentication before every query or write", async () => {
  const client = fake({ user: null });
  const service = createSupabaseJournalService(client);
  await assert.rejects(
    () => service.listJournals(),
    (error) => error.code === "UNAUTHENTICATED",
  );
  assert.equal(client.calls.length, 0);
});

test("lists only the current owner and applies date bounds", async () => {
  const client = fake();
  const service = createSupabaseJournalService(client);
  const journals = await service.listJournals({
    from: "2026-11-01",
    to: "2026-11-30",
  });
  assert.equal(journals.length, 1);
  assert.ok(
    client.calls.some(
      (call) =>
        call.operation === "eq" &&
        call.column === "user_id" &&
        call.value === "owner-a",
    ),
  );
  assert.ok(client.calls.some((call) => call.operation === "gte"));
  assert.ok(client.calls.some((call) => call.operation === "lte"));
});

test("create derives ownership from the authenticated user", async () => {
  const client = fake();
  const service = createSupabaseJournalService(client);
  await service.createJournal({
    entryDate: "2026-11-30",
    mood: "平靜",
    content: "內容",
    user_id: "attacker",
  });
  const insert = client.calls.find((call) => call.operation === "insert");
  assert.equal(insert.value.user_id, "owner-a");
  assert.equal(insert.value.content, "內容");
});

test("update filters by id and authenticated owner", async () => {
  const client = fake();
  const service = createSupabaseJournalService(client);
  await service.updateJournal("12", {
    entryDate: "2026-12-01",
    mood: "開心",
    content: "修改後內容",
  });
  const filters = client.calls.filter((call) => call.operation === "eq");
  assert.deepEqual(
    filters.map(({ column, value }) => [column, value]),
    [
      ["id", "12"],
      ["user_id", "owner-a"],
    ],
  );
  const update = client.calls.find((call) => call.operation === "update");
  assert.ok(!("user_id" in update.value));
});

test("an invisible row is reported as not found", async () => {
  const client = fake({ writeRow: null });
  const service = createSupabaseJournalService(client);
  await assert.rejects(
    () =>
      service.updateJournal("999", {
        entryDate: "2026-11-30",
        mood: "平靜",
        content: "內容",
      }),
    (error) => error.code === "NOT_FOUND",
  );
});
