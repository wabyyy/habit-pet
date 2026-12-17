import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { spawn } from "node:child_process";
import { chromium } from "playwright";
import { build } from "esbuild";
import { fixtureUsers } from "./auth-fixture.mjs";
import { createLocalHabitService } from "../../src/services/local-habit-service.js";
const base = process.env.QA_BASE_URL || "http://127.0.0.1:5173";
const server = process.env.QA_BASE_URL
  ? null
  : spawn(process.execPath, ["scripts/dev.mjs"], { stdio: "pipe" });
const artifacts = process.env.QA_ARTIFACT_DIR || "/tmp/habit-pet-week3";
await mkdir(artifacts, { recursive: true });
let browser;
try {
  for (let attempt = 0; server && attempt < 80; attempt++) {
    try {
      if ((await fetch(base, { signal: AbortSignal.timeout(2000) })).ok) break;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 100));
    if (attempt === 79) throw Error("Preview server did not start");
  }
  browser = await chromium.launch({
    headless: true,
    ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
      ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH }
      : {}),
  });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1100 },
    timezoneId: "UTC",
    locale: "zh-TW",
  });
  // Isolated component harness only: production always mounts the cloud workspace.
  // Bundle like the production entry: the friend panel now shares the pinned
  // Supabase SDK, which a browser cannot resolve from a bare npm import.
  const harness = await build({
    stdin: {
      contents: `import { mountHabitApp } from './src/habit-app.js'; import { createAccountLocalService } from './src/services/account-local-service.js'; const account=${JSON.stringify({ id: "11111111-1111-4111-8111-111111111111", email: "a@example.test" })}; mountHabitApp(document.getElementById('habit-app'), {service:createAccountLocalService(account), account});`,
      resolveDir: process.cwd(),
      sourcefile: "qa-local.js",
    },
    bundle: true,
    format: "esm",
    platform: "browser",
    target: "es2022",
    write: false,
  });
  await context.route(base + "/qa-local.js", (route) =>
    route.fulfill({
      contentType: "text/javascript",
      body: harness.outputFiles[0].text,
    }),
  );
  await context.route(
    (url) =>
      url.origin === new URL(base).origin &&
      ["/", "/index.html"].includes(url.pathname),
    async (route) => {
      const response = await route.fetch();
      await route.fulfill({
        response,
        body: (await response.text()).replace(
          'src="main.js"',
          'src="qa-local.js"',
        ),
      });
    },
  );
  const map = new Map();
  const storage = {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, v),
  };
  await createLocalHabitService({
    storage,
    now: () => new Date("2026-12-01T04:00:00Z"),
  }).listHabits();
  await context.addInitScript(
    ({ key, seed }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, seed);
    },
    {
      key: "slow-days:a-week2:v1:user:11111111-1111-4111-8111-111111111111",
      seed: [...map.values()][0],
    },
  );
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.clock.install({ time: new Date("2026-12-02T04:00:00Z") });
  await page.goto(base);
  const row = (name) =>
    page
      .locator(".habit-row")
      .filter({ has: page.getByText(name, { exact: true }) });
  await row("讀一點喜歡的書").waitFor();
  async function record(amount, time, notes = "") {
    await row("讀一點喜歡的書").locator(".completion-mark").click();
    await page
      .getByRole("spinbutton", { name: "這次完成多少？" })
      .fill(String(amount));
    await page.locator("[name=occurredAt]").fill(time);
    await page.locator("[name=notes]").fill(notes);
    await page
      .getByRole("button", { name: "記下這次努力", exact: true })
      .click();
    await page.getByRole("dialog").waitFor({ state: "hidden" });
    await row("讀一點喜歡的書").waitFor();
  }
  await record(25, "2026-12-02T09:00", "<img src=x onerror=alert(1)>");
  assert.match(await row("讀一點喜歡的書").textContent(), /25/);
  await row("讀一點喜歡的書").locator(".completion-mark").click();
  await page.locator("[name=quantity]").fill("35");
  await page.locator("[name=occurredAt]").fill("2026-12-02T09:00");
  await page.getByRole("button", { name: "記下這次努力", exact: true }).click();
  await page.getByRole("alert").filter({ hasText: "重疊" }).waitFor();
  assert.equal(
    await row("讀一點喜歡的書").locator(".row-quantity strong").textContent(),
    "25",
  );
  assert.equal(
    await page.evaluate(
      () =>
        JSON.parse(
          localStorage.getItem(
            "slow-days:a-week2:v1:user:11111111-1111-4111-8111-111111111111",
          ),
        ).activities.length,
    ),
    1,
  );
  await page.locator("[name=occurredAt]").fill("2026-12-02T09:35");
  assert.match(
    await page.locator("[data-activity-time-preview]").textContent(),
    /09:00–09:35/,
  );
  await page.getByRole("button", { name: "記下這次努力", exact: true }).click();
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  assert.match(await row("讀一點喜歡的書").textContent(), /已達標/);
  assert.equal(
    await row("讀一點喜歡的書").locator(".row-quantity strong").textContent(),
    "60",
  );
  await row("給自己一杯水").locator(".completion-mark").click();
  assert.equal(
    await page.locator("[name=occurredAt]").inputValue(),
    "2026-12-02T12:00",
  );
  await page.getByRole("button", { name: "完成並打勾", exact: true }).click();
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  assert.equal(
    await row("給自己一杯水").locator(".completion-mark").isDisabled(),
    true,
  );
  await row("讓背部好好動一動").locator(".completion-mark").click();
  await page.getByRole("button", { name: "完成並打勾", exact: true }).click();
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  assert.equal(
    await page.locator("[data-history-count]").textContent(),
    "最近 3 筆／共 4 筆",
  );
  assert.equal(await page.locator(".today-history .activity-card").count(), 3);
  await page.locator(".nav-link[data-view=activities]:visible").click();
  await page.locator(".activity-page .activity-card").first().waitFor();
  assert.equal(await page.locator(".activity-page .activity-card").count(), 4);
  assert.match(
    await page.locator(".activity-page .activity-card").nth(2).textContent(),
    /35 分鐘/,
  );
  assert.match(
    await page.locator(".activity-page .activity-card").last().textContent(),
    /<img src=x onerror=alert\(1\)>/,
  );
  assert.equal(
    await page.locator(".activity-page .activity-card img").count(),
    0,
  );
  assert.match(await page.locator(".activity-page").textContent(), /實際完成/);
  assert.match(await page.locator(".activity-page").textContent(), /送出時間/);
  await page.screenshot({
    path: `${artifacts}/desktop-activities.png`,
    fullPage: true,
  });
  await page.reload();
  await row("讀一點喜歡的書").waitFor();
  assert.equal(
    await row("讀一點喜歡的書").locator(".row-quantity strong").textContent(),
    "60",
  );
  await record(15, "2026-12-01T22:00");
  assert.equal(
    await row("讀一點喜歡的書").locator(".row-quantity strong").textContent(),
    "15",
  );
  await page.locator(".nav-link[data-view=activities]:visible").click();
  await page.locator(".backfill-tag").first().waitFor();
  assert.equal(await page.locator(".activity-page .activity-card").count(), 1);
  await page.getByRole("button", { name: "全部紀錄", exact: true }).click();
  await page.waitForFunction(
    () =>
      document.querySelectorAll(".activity-page .activity-card").length === 5,
  );
  await page.locator(".nav-link[data-view=today]:visible").click();
  await page.getByRole("button", { name: "今天", exact: true }).click();
  assert.equal(
    await page.locator("[data-history-count]").textContent(),
    "最近 3 筆／共 4 筆",
  );
  await row("讀一點喜歡的書").locator(".completion-mark").click();
  await page.locator("[name=quantity]").fill("-1");
  await page.getByRole("button", { name: "記下這次努力", exact: true }).click();
  await page.getByRole("alert").filter({ hasText: "大於 0" }).waitFor();
  assert.equal(await page.locator("[name=quantity]").inputValue(), "-1");
  await page.keyboard.press("Escape");
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  assert.equal(
    await row("讀一點喜歡的書").locator(".row-quantity strong").textContent(),
    "60",
  );
  await row("讀一點喜歡的書").locator(".completion-mark").click();
  await page.locator("[name=quantity]").fill("10");
  // Let the editor's scheduled initial focus finish before checking Shift+Tab.
  await page.clock.runFor(32);
  await page.getByRole("button", { name: "關閉活動記錄", exact: true }).focus();
  await page.keyboard.press("Shift+Tab");
  assert.equal(
    await page
      .getByRole("button", { name: "記下這次努力", exact: true })
      .evaluate((el) => el === document.activeElement),
    true,
  );
  await page.evaluate(() => {
    window.qaOriginalSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = () => {
      throw new DOMException("quota", "QuotaExceededError");
    };
  });
  await page.getByRole("button", { name: "記下這次努力", exact: true }).click();
  await page.getByRole("alert").filter({ hasText: "沒有儲存成功" }).waitFor();
  assert.equal(await page.locator("[name=quantity]").inputValue(), "10");
  await page.evaluate(() => {
    Storage.prototype.setItem = window.qaOriginalSetItem;
    delete window.qaOriginalSetItem;
  });
  await page.keyboard.press("Escape");
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  assert.equal(
    await row("讀一點喜歡的書").locator(".row-quantity strong").textContent(),
    "60",
  );
  for (const width of [320, 375, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      ),
      false,
      `overflow at ${width}px`,
    );
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: `${artifacts}/mobile-today.png`,
    fullPage: true,
  });
  await row("讀一點喜歡的書").locator(".completion-mark").click();
  await page.locator("[name=quantity]").fill("10");
  await page.screenshot({
    path: `${artifacts}/mobile-record.png`,
    fullPage: true,
  });
  assert.equal(
    await page.evaluate(
      () =>
        document.querySelector(".habit-dialog").scrollWidth >
        document.querySelector(".habit-dialog").clientWidth,
    ),
    false,
  );
  await page.keyboard.press("Escape");
  await page.locator(".nav-link[data-view=activities]:visible").click();
  await page.locator(".activity-page .activity-card").first().waitFor();
  await page.screenshot({
    path: `${artifacts}/mobile-activities.png`,
    fullPage: true,
  });
  await page.locator(".nav-link[data-view=today]:visible").click();
  await page.clock.setSystemTime(new Date("2026-12-02T16:01:00Z"));
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await page.waitForFunction(() =>
    document
      .querySelector(".calendar-heading")
      ?.textContent.includes("12月3日"),
  );
  assert.equal(
    await row("讀一點喜歡的書").locator(".row-quantity strong").textContent(),
    "0",
  );
  await page.evaluate(() => localStorage.setItem("qa-unrelated-data", "keep"));
  const countBeforeReset = await page.evaluate(
    () =>
      JSON.parse(
        localStorage.getItem(
          "slow-days:a-week2:v1:user:11111111-1111-4111-8111-111111111111",
        ),
      ).activities.length,
  );
  await page.goto(base + "/?reset=week3-overlap");
  await page.getByRole("dialog", { name: "重新開始測試？" }).waitFor();
  assert.ok(!new URL(page.url()).searchParams.has("reset"));
  await page.getByRole("button", { name: "先保留資料", exact: true }).click();
  assert.equal(
    await page.evaluate(
      () =>
        JSON.parse(
          localStorage.getItem(
            "slow-days:a-week2:v1:user:11111111-1111-4111-8111-111111111111",
          ),
        ).activities.length,
    ),
    countBeforeReset,
  );
  await page
    .getByRole("button", { name: "重設本機測試資料", exact: true })
    .click();
  await page.getByRole("button", { name: "恢復示範資料", exact: true }).click();
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  await row("讀一點喜歡的書").waitFor();
  assert.equal(await page.locator(".habit-row").count(), 4);
  assert.equal(
    await row("讀一點喜歡的書").locator(".row-quantity strong").textContent(),
    "0",
  );
  assert.equal(
    await page.locator("[data-history-count]").textContent(),
    "最近 0 筆／共 0 筆",
  );
  assert.equal(
    await page.evaluate(() => localStorage.getItem("qa-unrelated-data")),
    "keep",
  );
  assert.equal(
    await page.evaluate(
      () =>
        JSON.parse(
          localStorage.getItem(
            "slow-days:a-week2:v1:user:11111111-1111-4111-8111-111111111111",
          ),
        ).activities.length,
    ),
    0,
  );
  await page.reload();
  await row("讀一點喜歡的書").waitFor();
  assert.equal(
    await page.locator("[data-history-count]").textContent(),
    "最近 0 筆／共 0 筆",
  );
  await page.screenshot({
    path: `${artifacts}/reset-ready-mobile.png`,
    fullPage: true,
  });
  assert.deepEqual(errors, []);
  console.log(
    "PASS: overlap rejection, adjacent 25+35, unchanged totals on failure, check completion, persistence, backfill, sorting, reset/cancel/privacy, 320–1440px layout, Taiwan midnight.",
  );
  console.log(`Screenshots: ${artifacts}`);
} finally {
  await browser?.close();
  server?.kill();
}
