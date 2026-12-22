import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { spawn } from "node:child_process";
import { chromium } from "playwright";
import { mockAuth, fixtureUsers } from "./auth-fixture.mjs";
import { createCloudBackend } from "./cloud-fixture.mjs";
import {
  createNotebookBackend,
  installNotebookApi,
  ownerJournals,
} from "./stats-journals-fixture.mjs";
const base = process.env.QA_BASE_URL || "http://127.0.0.1:5173";
const artifacts =
  process.env.QA_ARTIFACT_DIR || "/tmp/habit-pet-stats-journals";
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
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  browser = await chromium.launch({
    headless: true,
    executablePath:
      process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || "/usr/bin/chromium",
  });
  const time = new Date("2026-12-10T09:00:00Z");
  const cloud = createCloudBackend({ seeded: false, now: () => time });
  const notebook = createNotebookBackend(),
    errors = [];
  async function open(index, viewport = { width: 1440, height: 1050 }) {
    const context = await browser.newContext({
      viewport,
      locale: "zh-TW",
      timezoneId: "UTC",
    });
    await mockAuth(context, { backend: cloud });
    await installNotebookApi(context, notebook);
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    page.on("pageerror", (e) => errors.push(e.message));
    await page.clock.install({ time });
    await page.goto(base);
    await page.locator("#login-form").waitFor();
    await page.locator("[name=email]").fill(fixtureUsers[index].email);
    await page.locator("[name=password]").fill("fixture-password");
    await page.getByRole("button", { name: "登入", exact: true }).click();
    await page.locator(".habit-workspace").waitFor();
    await page.waitForFunction(
      () =>
        document.querySelector("#habit-main")?.getAttribute("aria-busy") ===
        "false",
    );
    return { context, page };
  }
  const first = await open(0),
    p = first.page;
  const nav = async (page, name) => {
    await page.getByRole("button", { name, exact: true }).first().click();
  };
  async function createHabit(name, quantity) {
    await p.getByRole("button", { name: "新增習慣", exact: true }).click();
    await p.locator("#habit-form [name=name]").fill(name);
    if (quantity) {
      await p.locator('[data-goal="quantity"]').click();
      await p.locator("[name=target]").fill("60");
      await p.locator("[name=unitId]").selectOption("min");
    }
    await p.locator("#habit-form button[type=submit]").click();
    await p
      .locator('.modal-layer [role="dialog"]')
      .waitFor({ state: "hidden" });
  }
  await createHabit("每天讀一點書", true);
  await createHabit("喝一杯水", false);
  const habits = await cloud.services.get(fixtureUsers[0].id).listHabits();
  const book = habits.find((h) => h.name === "每天讀一點書"),
    water = habits.find((h) => h.name === "喝一杯水");
  notebook.stats.set(fixtureUsers[0].id, {
    today: "2026-12-10",
    completedDays: 10,
    habits: [
      {
        habitId: book.id,
        currentStreak: 3,
        longestStreak: 6,
        completedDays: 8,
        totalQuantity: 315.5,
        unitId: "min",
        unitLabel: "分鐘",
      },
      {
        habitId: water.id,
        currentStreak: 1,
        longestStreak: 2,
        completedDays: 5,
        totalQuantity: 5,
        unitId: "count",
        unitLabel: "次",
      },
    ],
  });
  async function record(id, amount, at) {
    await p
      .locator(`.habit-row button.completion-mark[data-id="${id}"]`)
      .click();
    if (amount) await p.locator("[name=quantity]").fill(String(amount));
    await p.locator("[name=occurredAt]").fill(at);
    await p.locator("#activity-form [type=submit]").click();
    await p
      .locator('.modal-layer [role="dialog"]')
      .waitFor({ state: "hidden" });
  }
  await record(book.id, 25, "2026-12-10T09:00");
  await record(book.id, 35, "2026-12-10T09:35");
  await record(water.id, null, "2026-12-10T10:00");
  await p.locator(".daily-completion-dialog[open]").waitFor();
  await p.getByRole("button", { name: "收下今天的成就" }).click();
  await nav(p, "習慣統計");
  await p.locator(".habit-stat-card").first().waitFor();
  const bookCard = p.locator(`[data-habit-stat-id="${book.id}"]`);
  assert.match(
    await bookCard.locator('[data-stat="streak"]').textContent(),
    /3\s*天/,
  );
  assert.match(
    await bookCard.locator('[data-stat="days"]').textContent(),
    /8\s*天/,
  );
  assert.match(
    await bookCard.locator('[data-stat="quantity"]').textContent(),
    /315.5\s*分鐘/,
  );
  assert.match(
    await p
      .locator(`[data-habit-stat-id="${water.id}"] [data-stat="quantity"]`)
      .textContent(),
    /5\s*次/,
  );
  assert.match(await p.locator(".stats-summary").textContent(), /10\s*天/);
  await p.screenshot({
    path: artifacts + "/stats-desktop.png",
    fullPage: true,
  });
  for (const width of [320, 390, 768, 1440]) {
    await p.setViewportSize({ width, height: 950 });
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
      `statistics overflow ${width}`,
    );
    if (width === 390)
      await p.screenshot({
        path: artifacts + "/stats-mobile.png",
        fullPage: true,
      });
  }
  await bookCard.getByRole("button", { name: /查看活動時間軸/ }).click();
  await p.locator(".activity-timeline").waitFor();
  assert.equal(await p.locator(".activity-card").count(), 2);
  assert.equal(await p.locator('[name="historyHabit"]').inputValue(), book.id);
  assert.deepEqual(await p.locator(".timeline-time time").allTextContents(), [
    "09:35",
    "09:00",
  ]);
  assert.match(
    await p.locator(".activity-interval").first().textContent(),
    /09:00–09:35/,
  );
  assert.match(
    await p.locator(".submitted-time").first().textContent(),
    /17:00/,
  );
  await p.locator('[name="historyHabit"]').selectOption("");
  assert.equal(await p.locator(".activity-card").count(), 3);
  notebook.failStats = true;
  await nav(p, "習慣統計");
  await p.getByRole("alert").waitFor();
  assert.equal(
    await p.locator(".habit-stat-card").count(),
    0,
    "failed stats do not fabricate zeros",
  );
  notebook.failStats = false;
  await p.getByRole("button", { name: "重新讀取統計" }).click();
  await p.locator(".habit-stat-card").first().waitFor();
  await nav(p, "心情日記");
  await p.locator(".journal-welcome").waitFor();
  const journals = ownerJournals(notebook, fixtureUsers[0].id);
  await p.getByRole("button", { name: "寫下心情", exact: true }).click();
  await p.locator(".diary-title").fill("在窗邊讀書");
  await p.locator("#journal-content").fill("   ");
  await p.getByRole("button", { name: "保存日記", exact: true }).click();
  await p.getByText("請寫下日記內容。").waitFor();
  assert.equal(journals.length, 0);
  assert.equal(await p.locator(".diary-title").inputValue(), "在窗邊讀書");
  await p
    .locator("#journal-content")
    .fill("今天讀了喜歡的書。\n<script>window.diaryXSS=true</script>");
  await p.locator(".journal-mood-option").filter({ hasText: "平靜" }).click();
  await p.getByRole("button", { name: "保存日記", exact: true }).click();
  await p.locator(".journal-detail").waitFor();
  assert.equal(journals.length, 1);
  assert.equal(journals[0].mood, "calm");
  assert.equal(
    await p.locator(".journal-detail h2").textContent(),
    "在窗邊讀書",
  );
  const originalId = journals[0].id;
  assert.match(await p.locator(".journal-content").textContent(), /<script>/);
  assert.equal(await p.locator(".journal-content script").count(), 0);
  assert.equal(await p.evaluate(() => window.diaryXSS), undefined);
  await p.getByRole("button", { name: "修改這篇日記", exact: true }).click();
  assert.equal(await p.locator(".diary-title").inputValue(), "在窗邊讀書");
  await p.locator(".diary-title").fill("");
  await p.locator("#journal-content").fill("今天有點累，但也完成了一件小事。");
  await p.locator(".journal-mood-option").filter({ hasText: "有點累" }).click();
  await p.getByRole("button", { name: "儲存修改", exact: true }).click();
  await p.locator(".journal-detail").waitFor();
  assert.equal(journals.length, 1);
  assert.equal(journals[0].id, originalId);
  assert.equal(journals[0].mood, "tired");
  assert.equal(journals[0].content, "今天有點累，但也完成了一件小事。");
  await p.reload();
  await p.locator(".habit-workspace").waitFor();
  await nav(p, "心情日記");
  await p.locator(`[data-journal-id="${originalId}"]`).click();
  assert.equal(
    await p.locator(".journal-content").textContent(),
    journals[0].content,
  );
  // Known write rejection preserves the editable draft and never shows success.
  await p.getByRole("button", { name: "修改這篇日記", exact: true }).click();
  await p.locator("#journal-content").fill("失敗也不該消失的草稿");
  notebook.failWrite = true;
  await p.getByRole("button", { name: "儲存修改", exact: true }).click();
  await p.locator(".journal-status[role=alert]").waitFor();
  assert.equal(
    await p.locator("#journal-content").inputValue(),
    "失敗也不該消失的草稿",
  );
  assert.equal(journals[0].content, "今天有點累，但也完成了一件小事。");
  notebook.failWrite = false;
  await p.getByRole("button", { name: "儲存修改", exact: true }).click();
  await p.locator(".journal-detail").waitFor();
  // A lost response is checked with a read; the UI never auto-replays INSERT.
  await p.getByRole("button", { name: "寫下心情", exact: true }).click();
  await p.locator("#journal-content").fill("今晚，也有值得感謝的小事。");
  notebook.dropWrite = true;
  await p.getByRole("button", { name: "保存日記", exact: true }).click();
  await p.locator(".journal-uncertain").waitFor();
  assert.equal(
    await p.getByRole("button", { name: "保存日記", exact: true }).isDisabled(),
    true,
  );
  assert.equal(journals.length, 2);
  await p
    .getByRole("button", { name: "查看這次儲存結果", exact: true })
    .click();
  await p.locator("[data-review-journal-id]").click();
  await p.locator(".journal-detail").waitFor();
  assert.equal(journals.length, 2);
  assert.equal(
    await p.locator(".journal-content").textContent(),
    "今晚，也有值得感謝的小事。",
  );
  await p.getByRole("button", { name: "寫下心情", exact: true }).click();
  await p.locator("#journal-content").fill("字".repeat(5001));
  const beforeInvalid = notebook.calls.filter(
    (c) => c.path.endsWith("/journals") && c.method === "POST",
  ).length;
  await p.getByRole("button", { name: "保存日記", exact: true }).click();
  await p.locator(".journal-status[role=alert]").waitFor();
  assert.equal(
    notebook.calls.filter(
      (c) => c.path.endsWith("/journals") && c.method === "POST",
    ).length,
    beforeInvalid,
  );
  assert.equal((await p.locator("#journal-content").inputValue()).length, 5001);
  p.once("dialog", (dialog) => dialog.accept());
  await p.getByRole("button", { name: "取消", exact: true }).click();
  // Cancel/leave protects a draft without persisting private text in browser storage.
  await p.getByRole("button", { name: "寫下心情", exact: true }).click();
  const secretDraft = "只留在記憶體的心情草稿-1730";
  await p.locator("#journal-content").fill(secretDraft);
  p.once("dialog", (dialog) => dialog.dismiss());
  await nav(p, "習慣統計");
  assert.equal(await p.locator("#journal-content").inputValue(), secretDraft);
  assert.equal(
    await p.evaluate(
      (text) =>
        [...Object.values(localStorage), ...Object.values(sessionStorage)].some(
          (v) => v.includes(text),
        ),
      secretDraft,
    ),
    false,
  );
  p.once("dialog", (dialog) => dialog.accept());
  await nav(p, "習慣統計");
  await p.locator(".habit-stat-card").first().waitFor();
  await nav(p, "心情日記");
  await p.locator(".journal-list-item").first().waitFor();
  assert.equal(await p.locator("#journal-form").count(), 0);
  // Preserve old/custom moods when only the content changes.
  journals.push({
    id: "7999",
    user_id: fixtureUsers[0].id,
    entry_date: "2026-12-09",
    mood: "值得記住",
    content: "從前的一篇日記。",
  });
  await p.locator('[name="journalFilterDate"]').fill("2026-12-09");
  await p.locator('[data-journal-id="7999"]').click();
  await p.getByRole("button", { name: "修改這篇日記", exact: true }).click();
  assert.equal(
    await p.locator('[name="mood"]:checked').inputValue(),
    "值得記住",
  );
  await p.locator("#journal-content").fill("從前的日記，現在多補一句。");
  await p.getByRole("button", { name: "儲存修改", exact: true }).click();
  await p.locator(".journal-detail").waitFor();
  assert.equal(journals.find((j) => j.id === "7999").mood, "值得記住");
  await p.getByRole("button", { name: "全部日記", exact: true }).click();
  await p.locator(".journal-list-item").nth(2).waitFor();
  // Another browser reads the same journal; a different account sees its own list.
  const second = await open(0, { width: 390, height: 844 });
  await nav(second.page, "心情日記");
  await second.page.locator(`[data-journal-id="${originalId}"]`).click();
  assert.equal(
    await second.page.locator(".journal-content").textContent(),
    "失敗也不該消失的草稿",
  );
  const third = await open(1, { width: 390, height: 844 });
  await nav(third.page, "心情日記");
  await third.page.locator(".journal-welcome").waitFor();
  assert.equal(await third.page.locator(".journal-list-item").count(), 0);
  ownerJournals(notebook, fixtureUsers[1].id).push(
    ...Array.from({ length: 55 }, (_, index) => ({
      id: String(8100 + index),
      user_id: fixtureUsers[1].id,
      entry_date: "2026-12-10",
      mood: "calm",
      content: `乙帳號自己的第 ${index + 1} 篇`,
    })),
  );
  await third.page
    .getByRole("button", { name: "重新讀取", exact: true })
    .click();
  await third.page.locator(".journal-list-item").nth(49).waitFor();
  assert.equal(await third.page.locator(".journal-list-item").count(), 50);
  await third.page
    .getByRole("button", { name: "載入更多日記", exact: true })
    .click();
  await third.page.locator(".journal-list-item").nth(54).waitFor();
  assert.equal(await third.page.locator(".journal-list-item").count(), 55);
  assert.equal(
    await third.page
      .getByRole("button", { name: "載入更多日記", exact: true })
      .count(),
    0,
  );

  notebook.failRead = true;
  await p.getByRole("button", { name: "重新讀取", exact: true }).click();
  await p.locator(".journal-list-error [role=alert]").waitFor();
  notebook.failRead = false;
  await p.getByRole("button", { name: "再試一次", exact: true }).click();
  await p.locator(".journal-list-item").nth(2).waitFor();
  // Diary pages remain available when the unrelated daily-progress API fails.
  cloud.fail = "list_daily_progress";
  await p.goto(base + "/?view=journals");
  await p.locator(".journal-list-item").first().waitFor();
  cloud.fail = null;
  // Width sweeps include the six destinations and the full editor.
  await p.getByRole("button", { name: "寫下心情", exact: true }).click();
  await p.locator("#journal-content").fill("今天，也慢慢來。");
  for (const width of [320, 390, 768, 1440]) {
    await p.setViewportSize({ width, height: 950 });
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
      `journal overflow ${width}`,
    );
    if (width === 390)
      await p.screenshot({
        path: artifacts + "/journal-mobile.png",
        fullPage: true,
      });
  }
  await p.screenshot({
    path: artifacts + "/journal-desktop.png",
    fullPage: true,
  });
  // Logout while a write awaits its response cannot restore the old private page.
  let release;
  notebook.writeGate = new Promise((resolve) => (release = resolve));
  await p.getByRole("button", { name: "保存日記", exact: true }).click();
  await p.getByRole("button", { name: "儲存中…", exact: true }).waitFor();
  const logout = await first.context.newPage();
  await logout.goto(base + "/auth-preview.html#profile");
  await logout.locator("#logout-button").click();
  await p.locator("#login-form").waitFor();
  release();
  notebook.writeGate = null;
  await p.clock.runFor(100);
  assert.equal(await p.locator(".journal-detail").count(), 0);
  assert.deepEqual(errors, []);
  const writes = notebook.calls.filter(
    (c) => ["POST", "PATCH"].includes(c.method) && c.path.endsWith("/journals"),
  );
  assert.ok(
    writes
      .filter((c) => c.method === "PATCH")
      .every(
        (c) => c.params.user_id === `eq.${c.id}` && !("user_id" in c.payload),
      ),
  );
  console.log(
    "PASS: shared SDK HTTP fixtures; authoritative per-habit stats/units, filtered actual-time timeline, journal create/read/edit, drafts, lost-response verification, custom moods, cross-browser/account reads, cancellation and 320–1440px. No live accounts/mail/database writes. Artifacts:",
    artifacts,
  );
  await second.context.close();
  await third.context.close();
} finally {
  await browser?.close();
  server?.kill();
}
