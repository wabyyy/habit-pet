import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { spawn } from "node:child_process";
import { chromium } from "playwright";
import { mockAuth, fixtureUsers } from "./auth-fixture.mjs";
import { createCloudBackend } from "./cloud-fixture.mjs";

const base = process.env.QA_BASE_URL || "http://127.0.0.1:5173";
const artifacts =
  process.env.QA_ARTIFACT_DIR || "/tmp/habit-pet-daily-completion";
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
    executablePath:
      process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || "/usr/bin/chromium",
    headless: true,
  });
  let time = new Date("2026-12-10T09:00:00Z");
  const backend = createCloudBackend({ seeded: false, now: () => time }),
    errors = [];
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    locale: "zh-TW",
    timezoneId: "UTC",
  });
  await mockAuth(context, { backend });
  const p = await context.newPage();
  p.setDefaultTimeout(15000);
  p.on("pageerror", (e) => errors.push(e.message));
  await p.clock.setFixedTime(time);
  const idle = async () =>
    p.waitForFunction(
      () =>
        document.querySelector("#habit-main")?.getAttribute("aria-busy") ===
        "false",
    );
  async function login(index) {
    await p.locator("#login-form").waitFor();
    await p.locator("[name=email]").fill(fixtureUsers[index].email);
    await p.locator("[name=password]").fill("fixture-password");
    await p.getByRole("button", { name: "登入", exact: true }).click();
    await p.locator(".habit-workspace").waitFor();
    await idle();
  }
  await p.goto(base);
  await login(0);
  assert.equal(
    await p.locator(".daily-completion-dialog[open]").count(),
    0,
    "empty account has no achievement",
  );
  async function make(name, quantity = false) {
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
    await idle();
  }
  await make("讀書", true);
  await make("喝水");
  const owner = fixtureUsers[0].id,
    service = backend.services.get(owner),
    store = backend.stores.get(owner),
    stored = JSON.parse(store.get(service.storageKey));
  stored.habits.forEach((h) => {
    h.createdOn = "2026-12-04";
    h.createdAt = "2026-12-04T00:00:00Z";
  });
  store.set(service.storageKey, JSON.stringify(stored));
  const [book, water] = stored.habits;
  for (let day = 4; day <= 9; day++) {
    const date = `2026-12-${String(day).padStart(2, "0")}`;
    await service.recordActivity({
      habitId: book.id,
      quantity: 60,
      occurredAt: `${date}T02:00:00Z`,
    });
    if (day === 9) continue; // Complete yesterday through the real form below.
    await service.recordActivity({
      habitId: water.id,
      quantity: 1,
      occurredAt: `${date}T03:00:00Z`,
    });
  }
  await p.reload();
  await idle();
  async function record(id, quantity, at) {
    await p
      .locator(`.habit-row button.completion-mark[data-id="${id}"]`)
      .click();
    if (quantity != null)
      await p.locator("#activity-form [name=quantity]").fill(String(quantity));
    await p.locator("#activity-form [name=occurredAt]").fill(at);
    await p.locator("#activity-form [type=submit]").click();
    await p
      .locator('.modal-layer [role="dialog"]')
      .waitFor({ state: "hidden" });
    await idle();
  }
  const popup = p.locator(".daily-completion-dialog[open]");
  async function waitSummary(value) {
    for (let n = 0; n < 60; n++) {
      if (
        (await popup.locator(".streak-number-reel").textContent()) === value
      ) {
        await p.waitForTimeout(50);
        return;
      }
      if (await popup.locator('[role="alert"]').count())
        throw Error(
          "Completion fixture failed: " + (await popup.textContent()),
        );
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw Error(
      "Completion fixture did not settle: " + (await popup.textContent()),
    );
  }
  await record(water.id, null, "2026-12-09T11:00");
  assert.equal(
    await popup.count(),
    0,
    "backfilling the last habit of yesterday should not celebrate today",
  );
  await p.getByRole("button", { name: "今天", exact: true }).click();
  await idle();
  // The backfill must still be part of the 6 → 7 streak below.
  await record(book.id, 25, "2026-12-10T09:00");
  assert.equal(await popup.count(), 0, "partial quantity is not all complete");
  await record(book.id, 35, "2026-12-10T09:35");
  assert.equal(
    await popup.count(),
    0,
    "one unfinished habit prevents celebration",
  );
  await record(water.id, null, "2026-12-10T10:00");
  await popup.waitFor();
  await waitSummary("67");
  assert.deepEqual(
    await popup.locator(".streak-number-reel b").allTextContents(),
    ["6", "7"],
  );
  assert.equal(
    await popup.getByRole("progressbar").getAttribute("aria-valuenow"),
    "2",
  );
  assert.equal(
    await popup.getByRole("progressbar").getAttribute("aria-valuemax"),
    "2",
  );
  assert.equal(await popup.locator(".award-halo").count(), 1);
  assert.equal(
    await popup.locator("linearGradient,radialGradient").count(),
    0,
    "matte sphere has no glossy gradient",
  );
  await p.waitForTimeout(2300);
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: `${artifacts}/daily-completion-mobile.png` });
  for (const [width, height] of [
    [320, 568],
    [375, 667],
    [390, 844],
    [1440, 1050],
  ]) {
    await p.setViewportSize({ width, height });
    const g = await popup.evaluate((el) => ({
      h: el.clientHeight,
      sh: el.scrollHeight,
      w: el.clientWidth,
      sw: el.scrollWidth,
    }));
    assert.ok(
      g.sh <= g.h + 1 && g.sw <= g.w + 1,
      JSON.stringify({ width, height, ...g }),
    );
  }
  await p.screenshot({ path: `${artifacts}/daily-completion-desktop.png` });
  await popup.getByRole("button", { name: "再看一次", exact: true }).click();
  await p.emulateMedia({ reducedMotion: "reduce" });
  assert.ok(
    await popup.getByRole("button", { name: "動態已減少" }).isDisabled(),
  );
  await popup.getByRole("button", { name: "收下今天的成就" }).click();
  await popup.waitFor({ state: "hidden" });
  await p.reload();
  await idle();
  assert.equal(await popup.count(), 0, "refresh does not replay automatically");
  await record(book.id, 5, "2026-12-10T11:00");
  assert.equal(
    await popup.count(),
    0,
    "extra quantity after completion does not replay",
  );
  backend.fail = "/habit_checkins";
  await p.getByRole("button", { name: "查看今天的成就" }).click();
  await popup.getByRole("alert").waitFor();
  assert.deepEqual(
    await popup.locator(".streak-number-reel b").allTextContents(),
    ["—", "—"],
    "history error must not invent a fresh streak",
  );
  assert.equal(
    await popup.getByRole("progressbar").getAttribute("aria-valuenow"),
    "2",
  );
  backend.fail = null;
  await popup.getByRole("button", { name: "重讀連續天數" }).click();
  await p.waitForFunction(
    () =>
      document.querySelector(".daily-completion-dialog .streak-number-reel")
        ?.textContent === "67",
  );
  await p.keyboard.press("Escape");
  await popup.waitFor({ state: "hidden" });
  await p.waitForFunction(
    () => document.activeElement.dataset.action === "celebrate",
  );
  time = new Date("2026-12-11T09:00:00Z");
  await p.clock.setFixedTime(time);
  await p.reload();
  await idle();
  await record(book.id, 60, "2026-12-11T10:00");
  assert.equal(await popup.count(), 0);
  await record(water.id, null, "2026-12-11T11:00");
  await popup.waitFor();
  await p.waitForFunction(
    () =>
      document.querySelector(".daily-completion-dialog .streak-number-reel")
        ?.textContent === "78",
  );
  await popup.getByRole("button", { name: "收下今天的成就" }).click();
  await p.getByRole("button", { name: "登出", exact: true }).click();
  await login(1);
  await make("自己的第一個習慣");
  const own = (await backend.services.get(fixtureUsers[1].id).listHabits())[0];
  await record(own.id, null, "2026-12-11T12:00");
  await popup.waitFor();
  await p.waitForFunction(
    () =>
      document.querySelector(".daily-completion-dialog .streak-number-reel")
        ?.textContent === "01",
  );
  assert.equal(
    await popup.getByRole("progressbar").getAttribute("aria-valuemax"),
    "1",
  );
  assert.deepEqual(errors, []);
  console.log(
    "PASS: server-confirmed completion, actual 6→7 and 7→8, 0→1 for a second account, no partial/refresh/extra-entry replay, error/retry, matte sphere/halo, reduced motion, responsive layout.",
  );
  await context.close();
} finally {
  await browser?.close();
  server?.kill("SIGTERM");
}
