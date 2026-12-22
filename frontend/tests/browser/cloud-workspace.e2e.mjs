import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";
import { mockAuth, fixtureUsers } from "./auth-fixture.mjs";
import { createCloudBackend } from "./cloud-fixture.mjs";
const base = process.env.QA_BASE_URL || "http://127.0.0.1:5173";
const server = process.env.QA_BASE_URL
  ? null
  : spawn(process.execPath, ["scripts/dev.mjs"], { stdio: "pipe" });
const artifacts = process.env.QA_ARTIFACT_DIR || "/tmp/habit-pet-cloud";
await mkdir(artifacts, { recursive: true });
const time = new Date("2026-12-03T12:00:00Z");
const backend = createCloudBackend({ seeded: false, now: () => time });
let browser;
try {
  for (let n = 0; server && n < 80; n++) {
    try {
      if ((await fetch(base)).ok) break;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 100));
    if (n === 79) throw Error("Cloud preview did not start");
  }
  browser = await chromium.launch({
    headless: true,
    executablePath:
      process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || "/usr/bin/chromium",
  });
  const errors = [];
  async function openAccount(index, viewport = { width: 1440, height: 1000 }) {
    const context = await browser.newContext({
      viewport,
      locale: "zh-TW",
      timezoneId: "UTC",
    });
    await mockAuth(context, { backend });
    await context.addInitScript(() =>
      localStorage.setItem(
        "slow-days:a-week2:v1:user:11111111-1111-4111-8111-111111111111",
        "legacy-draft-preserved",
      ),
    );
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
  const first = await openAccount(0),
    p = first.page;
  assert.equal(
    await p.locator(".habit-row").count(),
    0,
    "new cloud account starts empty, without demo habits",
  );
  assert.equal(
    await p
      .getByRole("button", { name: "重設本機測試資料", exact: true })
      .count(),
    0,
  );
  assert.match(await p.locator(".local-indicator").textContent(), /雲端帳號/);
  async function createHabit(name, quantity) {
    await p.getByRole("button", { name: "新增習慣", exact: true }).click();
    await p.locator("#habit-form [name=name]").fill(name);
    if (quantity) {
      await p.locator('[data-goal="quantity"]').click();
      await p.locator("[name=target]").fill("60");
      await p.locator("[name=unitId]").selectOption("min");
    }
    await p.locator('[data-action="more-icons"]').click();
    assert.equal(await p.locator("#extra-icons [data-icon]").count(), 20);
    await p.locator('[data-icon="study"]').click();
    assert.equal(await p.locator("[name=name]").inputValue(), name);
    await p.locator("#habit-form button[type=submit]").click();
    await p.getByRole("dialog").waitFor({ state: "hidden" });
    await p.getByText(name, { exact: true }).first().waitFor();
  }
  await createHabit("雲端讀書", true);
  const second = await openAccount(0, { width: 390, height: 844 }),
    q = second.page;
  const row = (page, name) =>
    page
      .locator(".habit-row")
      .filter({ has: page.getByText(name, { exact: true }) });
  assert.equal(
    await row(q, "雲端讀書").locator(".row-quantity strong").textContent(),
    "0",
  );
  await row(q, "雲端讀書").locator(".habit-art.study").waitFor();
  await row(q, "雲端讀書").locator(".row-edit").click();
  await q.locator('[data-action="more-icons"]').click();
  await q.locator("[data-icon=study][aria-pressed=true]").waitFor();
  await q.screenshot({ path: artifacts + "/more-icons.png" });
  await q.keyboard.press("Escape");
  assert.equal(await q.locator("#habit-form").count(), 1);
  await q.keyboard.press("Escape");
  async function record(amount, at) {
    await row(p, "雲端讀書").locator(".completion-mark").click();
    assert.equal(
      await p.locator("[name=notes]").getAttribute("maxlength"),
      "300",
    );
    await p.locator("[name=quantity]").fill(String(amount));
    await p.locator("[name=occurredAt]").fill(at);
    await p.getByRole("button", { name: "記下這次努力", exact: true }).click();
  }
  await record(25, "2026-12-03T10:00");
  await p.getByRole("dialog").waitFor({ state: "hidden" });
  await q.reload();
  await row(q, "雲端讀書").waitFor();
  assert.equal(
    await row(q, "雲端讀書").locator(".row-quantity strong").textContent(),
    "25",
    "second independent browser reads the shared cloud response",
  );
  await record(35, "2026-12-03T10:35");
  await p.locator('.modal-layer [role="dialog"]').waitFor({ state: "hidden" });
  await p.locator(".daily-completion-dialog[open]").waitFor();
  await p.getByRole("button", { name: "收下今天的成就" }).click();
  await q.reload();
  await row(q, "雲端讀書").waitFor();
  assert.equal(
    await row(q, "雲端讀書").locator(".row-quantity strong").textContent(),
    "60",
  );
  assert.match(await row(q, "雲端讀書").textContent(), /已達標/);
  await record(35, "2026-12-03T10:00");
  await p.getByRole("alert").filter({ hasText: "重疊" }).waitFor();
  assert.equal(
    (await backend.services.get(fixtureUsers[0].id).listActivities()).length,
    2,
  );
  await p.keyboard.press("Escape");
  await p.getByRole("dialog").waitFor({ state: "hidden" });
  await createHabit("雲端完成一次", false);
  await row(p, "雲端完成一次").locator(".completion-mark").click();
  await p.locator("[name=occurredAt]").fill("2026-12-03T10:40");
  await p.getByRole("button", { name: "完成並打勾", exact: true }).click();
  await p.getByRole("dialog").waitFor({ state: "hidden" });
  assert.equal(
    await row(p, "雲端完成一次").locator(".completion-mark").isDisabled(),
    true,
  );
  const third = await openAccount(1, { width: 390, height: 844 });
  assert.equal(
    await third.page.locator(".habit-row").count(),
    0,
    "another account cannot see the first account's cloud rows",
  );
  backend.fail = "list_daily_progress";
  await q.reload();
  await q.getByRole("alert").waitFor();
  assert.equal(
    await q.locator(".habit-row").count(),
    0,
    "failed progress cannot become local demo progress",
  );
  backend.fail = null;
  await q.getByRole("button", { name: "再試一次", exact: true }).click();
  await row(q, "雲端讀書").waitFor();
  assert.equal(
    await row(q, "雲端讀書").locator(".row-quantity strong").textContent(),
    "60",
  );
  await p.goto(base + "/?reset=week3-overlap");
  await row(p, "雲端讀書").waitFor();
  assert.equal(
    await p.getByRole("dialog").count(),
    0,
    "a legacy reset URL cannot reset cloud data",
  );
  assert.equal(
    (await backend.services.get(fixtureUsers[0].id).listActivities()).length,
    3,
  );
  assert.equal(
    await p.evaluate(() =>
      localStorage.getItem(
        "slow-days:a-week2:v1:user:11111111-1111-4111-8111-111111111111",
      ),
    ),
    "legacy-draft-preserved",
  );
  for (const width of [320, 390, 768, 1440]) {
    await p.setViewportSize({ width, height: 950 });
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
      `overflow at ${width}`,
    );
    if (width === 390)
      await p.screenshot({
        path: artifacts + "/cloud-mobile.png",
        fullPage: true,
      });
  }
  await p.screenshot({
    path: artifacts + "/cloud-desktop.png",
    fullPage: true,
  });
  const writes = backend.calls.filter((c) => c.method === "POST");
  assert.ok(writes.some((c) => c.path.endsWith("/rpc/save_habit_settings")));
  assert.ok(writes.some((c) => c.path.endsWith("/rpc/record_activity")));
  for (const write of writes) {
    assert.ok(write.path.includes("/rpc/"));
    assert.ok(!("user_id" in write.payload));
    assert.ok(!("p_user_id" in write.payload));
    assert.ok(!("submitted_at" in write.payload));
  }
  assert.deepEqual(errors, []);
  console.log(
    "PASS: cloud workspace HTTP contract, two independent browsers, account isolation, server errors, protected local drafts, 320–1440px. No real accounts/data used.",
  );
  await first.context.close();
  await second.context.close();
  await third.context.close();
} finally {
  await browser?.close();
  server?.kill();
}
