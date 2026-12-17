import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { spawn } from "node:child_process";
import { chromium } from "playwright";
import { mockAuth, fixtureUsers } from "./auth-fixture.mjs";
import { createCloudBackend } from "./cloud-fixture.mjs";
import {
  createNotebookBackend,
  installNotebookApi,
} from "./stats-journals-fixture.mjs";

// Fixed server responses verify A's rendering/lifecycle, not a second copy of
// C's streak algorithm. The real SQL calculation is tested by the read-only SQL.
const base = process.env.QA_BASE_URL || "http://127.0.0.1:5173";
const artifacts =
  process.env.QA_ARTIFACT_DIR || "/tmp/habit-pet-history-boundaries";
const server = process.env.QA_BASE_URL
  ? null
  : spawn(process.execPath, ["scripts/dev.mjs"], { stdio: "pipe" });
await mkdir(artifacts, { recursive: true });
let browser;
try {
  for (let n = 0; server && n < 80; n++) {
    try {
      if ((await fetch(base)).ok) break;
    } catch {}
    if (n === 79) throw Error("Preview did not start");
    await new Promise((r) => setTimeout(r, 100));
  }
  browser = await chromium.launch({
    headless: true,
    executablePath:
      process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || "/usr/bin/chromium",
  });
  let now = new Date("2026-12-06T15:59:00Z"); // Sunday 23:59, Taipei; browser stays in UTC.
  const cloud = createCloudBackend({ seeded: false, now: () => now });
  const notebook = createNotebookBackend();
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    locale: "zh-TW",
    timezoneId: "UTC",
  });
  await mockAuth(context, { signedIn: true, backend: cloud });
  await installNotebookApi(context, notebook);
  const page = await context.newPage(),
    errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(15000);
  await page.clock.setFixedTime(now);
  const idle = () =>
    page.waitForFunction(
      () =>
        document.querySelector("#habit-main")?.getAttribute("aria-busy") ===
        "false",
    );
  const nav = async (name) => {
    await page.getByRole("button", { name, exact: true }).first().click();
    await idle();
  };
  const advance = async (iso, focus = true) => {
    now = new Date(iso);
    await page.clock.setFixedTime(now);
    if (focus)
      await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await idle();
  };
  const selectedDate = () =>
    page.locator(".week-days .day.selected").getAttribute("data-date");
  await page.goto(base);
  await idle();
  const local = cloud.services.get(fixtureUsers[0].id);
  const store = cloud.stores.get(fixtureUsers[0].id);
  const book = await local.createHabit({
    name: "週一三五讀書",
    period: "morning",
    iconId: "book",
    weekdays: [1, 3, 5],
    goal: { type: "quantity", target: 30, unitId: "minute" },
  });
  // HTTP fixture only: establish an older creation date so backfill is allowed.
  book.id = "1001";
  const snapshot = JSON.parse(store.get(local.storageKey));
  Object.assign(snapshot.habits[0], {
    id: book.id,
    createdOn: "2026-12-04",
    createdAt: "2026-12-03T16:00:00Z",
  });
  store.set(local.storageKey, JSON.stringify(snapshot));
  await local.recordActivity({
    habitId: book.id,
    quantity: 30,
    occurredAt: "2026-12-04T02:00:00Z",
  });
  function stats(today, streak, days, quantity) {
    notebook.stats.set(fixtureUsers[0].id, {
      today,
      completedDays: days,
      habits: [
        {
          habitId: book.id,
          currentStreak: streak,
          longestStreak: Math.max(streak, Math.min(days, 2)),
          completedDays: days,
          totalQuantity: quantity,
          unitId: "min",
          unitLabel: "分鐘",
        },
      ],
    });
  }
  stats("2026-12-06", 1, 1, 30);
  await page.reload();
  await idle();
  assert.match(
    await page.locator(".checkin-toolbar").textContent(),
    /休息日.*連續紀錄會保留/,
  );
  await page.locator('.checkin-toolbar [data-action="record"]').click();
  assert.match(await page.locator(".toast").textContent(), /休息日/);
  assert.equal(await page.locator("#activity-form").count(), 0);
  await nav("習慣統計");
  const card = page.locator(`[data-habit-stat-id="${book.id}"]`);
  assert.match(
    await card.locator('[data-stat="streak"]').textContent(),
    /1\s*天/,
  );
  assert.match(
    await card.locator('[data-stat="days"]').textContent(),
    /1\s*天/,
  );
  assert.match(
    await card.locator('[data-stat="quantity"]').textContent(),
    /30\s*分鐘/,
  );
  assert.match(await card.textContent(), /每週一、三、五/);

  // Midnight while another page is open, followed by navigation, advances today.
  stats("2026-12-07", 1, 1, 30);
  await advance("2026-12-06T16:05:00Z", false);
  await nav("今日習慣");
  assert.equal(await selectedDate(), "2026-12-07");
  assert.match(
    await page.locator(".progress-heading").textContent(),
    /0\s*\/\s*1/,
  );

  // An activity draft remains on its chosen date at midnight; cancelling catches up immediately.
  await page.locator('.checkin-toolbar [data-action="record"]').click();
  await page.locator("[name=quantity]").fill("12.5");
  const draftDate = await page.locator("[name=occurredAt]").inputValue();
  await advance("2026-12-07T16:05:00Z");
  assert.equal(await page.locator("[name=occurredAt]").inputValue(), draftDate);
  assert.equal(await page.locator("[name=quantity]").inputValue(), "12.5");
  await page.getByRole("button", { name: "先收起來", exact: true }).click();
  await idle();
  assert.equal(await selectedDate(), "2026-12-08");
  assert.match(await page.locator(".checkin-toolbar").textContent(), /休息日/);

  // A manually selected historical date stays pinned across midnight.
  await page.locator('[data-date="2026-12-07"]').click();
  await idle();
  await advance("2026-12-08T16:05:00Z");
  assert.equal(await selectedDate(), "2026-12-07");
  assert.match(await page.locator(".checkin-toolbar").textContent(), /補記/);
  await page.locator('.checkin-toolbar [data-action="record"]').click();
  await page.locator("[name=quantity]").fill("29.99");
  await page.locator("[name=occurredAt]").fill("2026-12-07T00:10");
  assert.match(
    await page.locator("[data-activity-time-preview]").textContent(),
    /2026\/12\/06\s+23:40:00.600–2026\/12\/07\s+00:10:00.000/,
  );
  await page.locator("#activity-form [type=submit]").click();
  await page
    .locator('.modal-layer [role="dialog"]')
    .waitFor({ state: "hidden" });
  await idle();
  assert.equal(await selectedDate(), "2026-12-07");
  assert.match(
    await page.locator(".progress-heading").textContent(),
    /0\s*\/\s*1/,
  );
  assert.match(await page.locator(".toast").textContent(), /2026-12-07/);
  assert.equal(await page.locator(".daily-completion-dialog[open]").count(), 0);
  await page.locator('.checkin-toolbar [data-action="record"]').click();
  await page.locator("[name=quantity]").fill("0.01");
  await page.locator("[name=occurredAt]").fill("2026-12-07T00:11");
  await page.locator("#activity-form [type=submit]").click();
  await page
    .locator('.modal-layer [role="dialog"]')
    .waitFor({ state: "hidden" });
  await idle();
  assert.match(
    await page.locator(".progress-heading").textContent(),
    /1\s*\/\s*1/,
  );
  assert.equal(await page.locator(".backfill-tag").count(), 2);
  stats("2026-12-09", 2, 2, 60);
  await nav("習慣統計");
  assert.match(
    await card.locator('[data-stat="streak"]').textContent(),
    /2\s*天/,
  );
  assert.match(
    await card.locator('[data-stat="days"]').textContent(),
    /2\s*天/,
  );
  assert.match(
    await card.locator('[data-stat="quantity"]').textContent(),
    /60\s*分鐘/,
  );
  await card.getByRole("button", { name: /查看活動時間軸/ }).click();
  await idle();
  assert.equal(await page.locator(".activity-card").count(), 3);
  assert.equal(
    await page.locator('[name="historyHabit"]').inputValue(),
    book.id,
  );
  assert.match(
    await page.locator(".activity-card").first().textContent(),
    /0.01 分鐘/,
  );
  await page.getByRole("button", { name: "指定日期", exact: true }).click();
  await idle();
  await page.locator('[name="historyDate"]').fill("2026-12-06");
  await idle();
  assert.equal(await page.locator(".activity-card").count(), 0);
  await page.screenshot({
    path: `${artifacts}/history-empty-mobile.png`,
    fullPage: true,
  });

  // A journal draft is never moved to another date by the workspace timer.
  await nav("心情日記");
  await page.getByRole("button", { name: "寫下心情", exact: true }).click();
  await page.locator("#journal-content").fill("寫到一半，保留這一天。");
  const journalDate = await page.locator('[name="entryDate"]').inputValue();
  await advance("2026-12-09T16:05:00Z");
  assert.equal(
    await page.locator('[name="entryDate"]').inputValue(),
    journalDate,
  );
  assert.equal(
    await page.locator("#journal-content").inputValue(),
    "寫到一半，保留這一天。",
  );
  page.once("dialog", (dialog) => dialog.accept());
  await nav("今日習慣");
  assert.equal(
    await selectedDate(),
    "2026-12-06",
    "history remains pinned when leaving journals",
  );
  await page.getByRole("button", { name: "今天", exact: true }).click();
  await idle();
  assert.equal(await selectedDate(), "2026-12-10");

  // A read spanning midnight is discarded, including the old statistics date.
  stats("2026-12-10", 0, 2, 60);
  let release, entered;
  const gate = new Promise((r) => {
    release = r;
  });
  const statsCallsBefore = notebook.calls.filter((call) =>
    call.path.endsWith("/rpc/list_habit_stats"),
  ).length;
  const started = new Promise((r) => {
    entered = r;
  });
  const intercept = async (route) => {
    entered();
    await gate;
    await route.fallback();
  };
  await context.route("**/rest/v1/rpc/list_habit_stats", intercept);
  await page
    .getByRole("button", { name: "習慣統計", exact: true })
    .first()
    .click();
  await started;
  stats("2026-12-11", 0, 2, 60);
  now = new Date("2026-12-10T16:05:00Z");
  await page.clock.setFixedTime(now);
  release();
  await idle();
  await context.unroute("**/rest/v1/rpc/list_habit_stats", intercept);
  assert.ok(
    notebook.calls.filter((call) => call.path.endsWith("/rpc/list_habit_stats"))
      .length >=
      statsCallsBefore + 2,
    "midnight requires a new statistics read",
  );
  assert.match(
    await page.locator(".stats-summary").textContent(),
    /2026-12-11/,
  );
  assert.match(
    await card.locator('[data-stat="streak"]').textContent(),
    /0\s*天/,
  );
  notebook.stats.get(fixtureUsers[0].id).habits[0].totalQuantity = null;
  await page.getByRole("button", { name: "更新統計", exact: true }).click();
  await idle();
  await page
    .getByRole("button", { name: "重新讀取統計", exact: true })
    .waitFor();
  assert.equal(await page.locator('[data-stat="quantity"]').count(), 0);
  stats("2026-12-11", 0, 2, 60);
  await page.getByRole("button", { name: "重新讀取統計", exact: true }).click();
  await idle();
  // Yesterday's celebration closes at midnight instead of claiming today's
  // resting schedule is complete. The already approved animation stays intact.
  await nav("今日習慣");
  await page.getByRole("button", { name: "今天", exact: true }).click();
  await idle();
  await page.locator('.checkin-toolbar [data-action="record"]').click();
  await page.locator("[name=quantity]").fill("30");
  await page.locator("[name=occurredAt]").fill("2026-12-11T00:03");
  await page.locator("#activity-form [type=submit]").click();
  await page
    .locator('.modal-layer [role="dialog"]')
    .waitFor({ state: "hidden" });
  await page
    .locator(".daily-completion-dialog[open]:not(.is-pending)")
    .waitFor();
  await advance("2026-12-11T16:05:00Z");
  assert.equal(await page.locator(".daily-completion-dialog[open]").count(), 0);
  assert.equal(await selectedDate(), "2026-12-12");
  assert.match(await page.locator(".checkin-toolbar").textContent(), /休息日/);
  stats("2026-12-12", 1, 3, 90);
  await nav("習慣統計");
  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({ width, height: 950 });
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    );
  }
  await page.screenshot({
    path: `${artifacts}/stats-boundaries-desktop.png`,
    fullPage: true,
  });
  assert.deepEqual(errors, []);
  console.log(
    "History, decimal totals, rest days, account timezone, midnight navigation/drafts/in-flight reads: passed.",
  );
  await context.close();
} finally {
  await browser?.close();
  server?.kill("SIGTERM");
}
