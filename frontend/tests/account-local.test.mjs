import test from "node:test";
import assert from "node:assert/strict";
import { createAccountLocalService } from "../src/services/account-local-service.js";
import { createProfilePage } from "../src/pages/profile-page.js";
const a = {
  id: "11111111-1111-4111-8111-111111111111",
  user_metadata: { timezone: "Asia/Taipei" },
};
const b = {
  id: "22222222-2222-4222-8222-222222222222",
  user_metadata: { timezone: "UTC" },
};
test("account-local previews isolate activities and reset without adopting anonymous or other-account records", async () => {
  const records = new Map([["slow-days:a-week2:v1", "legacy-preserved"]]);
  const storage = {
    getItem: (key) => records.get(key) ?? null,
    setItem: (key, value) => records.set(key, value),
  };
  const options = { storage, now: () => new Date("2026-12-02T04:00:00Z") };
  const sa = createAccountLocalService(a, options),
    sb = createAccountLocalService(b, options);
  const [habit] = await sa.listHabits();
  await sa.recordActivity(
    {
      habitId: habit.id,
      quantity: 1,
      occurredAt: "2026-12-02T02:00:00Z",
      notes: "A private note",
    },
    { requestId: "a-check" },
  );
  assert.equal((await sa.listActivities()).length, 1);
  assert.equal((await sb.listActivities()).length, 0);
  assert.notEqual(sa.storageKey, sb.storageKey);
  assert.equal(
    (await createAccountLocalService(a, options).listActivities()).length,
    1,
  );
  await sb.resetDemoData();
  assert.equal((await sa.listActivities()).length, 1);
  assert.equal(records.get("slow-days:a-week2:v1"), "legacy-preserved");
});
test("an absent or invalid account cannot fall back to the anonymous store; invalid timezone is safe", () => {
  assert.throws(() => createAccountLocalService(null), /verified account/);
  assert.throws(
    () => createAccountLocalService({ id: "../another-user" }),
    /verified account/,
  );
  assert.equal(
    createAccountLocalService({
      ...a,
      user_metadata: { timezone: "not/a/timezone" },
    }).timezone,
    "Asia/Taipei",
  );
});
test("profile keeps escaped account fields, a return-home link and a read-only friend-code placeholder", () => {
  const markup = createProfilePage({
    ...a,
    email: "<script>alert(1)</script>",
    user_metadata: { nickname: "<img onerror=alert(1)>" },
  });
  assert.ok(!markup.includes("<script>"));
  assert.ok(!markup.includes("<img onerror"));
  assert.match(markup, /href="\.\/index.html"/);
  assert.match(markup, /name="friendCode"[^>]*readonly/);
});
