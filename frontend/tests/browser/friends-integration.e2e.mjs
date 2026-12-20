import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { spawn } from "node:child_process";
import { chromium } from "playwright";
import { mockAuth, fixtureUsers } from "./auth-fixture.mjs";
import { createPetBackend, installPetApi, petAccount } from "./pet-fixture.mjs";
import { createCloudBackend } from "./cloud-fixture.mjs";
import { createFriendsBackend, installFriendsApi } from "./friends-fixture.mjs";
import {
  createNotebookBackend,
  installNotebookApi,
} from "./stats-journals-fixture.mjs";

const base = process.env.QA_BASE_URL || "http://127.0.0.1:5173";
const artifacts = process.env.QA_ARTIFACT_DIR || "/workspace/work/b-friends-qa";
const server = process.env.QA_BASE_URL
  ? null
  : spawn(process.execPath, ["scripts/dev.mjs"], { stdio: "pipe" });
const now = new Date("2026-12-10T09:00:00Z");
const cloud = createCloudBackend({ now: () => now }),
  friends = createFriendsBackend(),
  notebook = createNotebookBackend();
const errors = [];
let browser;
await mkdir(artifacts, { recursive: true });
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
  const idle = (p) =>
    p.waitForFunction(
      () =>
        document.querySelector("#habit-main")?.getAttribute("aria-busy") ===
        "false",
    );
  async function open(index) {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      locale: "zh-TW",
      timezoneId: "UTC",
    });
    await mockAuth(context, { backend: cloud });
    await installNotebookApi(context, notebook);
    await installFriendsApi(context, friends, cloud);
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    page.on("pageerror", (e) => errors.push(e.message));
    await page.clock.setFixedTime(now);
    await page.goto(base);
    await page.locator("#login-form").waitFor();
    await page.locator("[name=email]").fill(fixtureUsers[index].email);
    await page.locator("[name=password]").fill("fixture-password");
    await page.getByRole("button", { name: "登入", exact: true }).click();
    await idle(page);
    return { page, context };
  }
  const first = await open(0),
    second = await open(1),
    a = first.page,
    b = second.page;
  async function nav(page, name) {
    await page.getByRole("button", { name, exact: true }).first().click();
    await idle(page);
    if (name === "好友")
      await page.locator(".friend-loading").waitFor({ state: "hidden" });
  }
  async function refresh(page) {
    await page.getByRole("button", { name: "更新清單", exact: true }).click();
    await page.locator(".friend-loading").waitFor({ state: "hidden" });
  }
  const section = (p, title) =>
    p
      .locator(".friend-list-card")
      .filter({ has: p.getByRole("heading", { name: title, exact: true }) });
  async function search(page, code) {
    await page.getByRole("button", { name: "新增好友", exact: true }).click();
    await page.locator("#friend-code-input").fill(code);
    await page.getByRole("button", { name: "查詢好友", exact: true }).click();
    await page.getByRole("button", { name: "查詢好友", exact: true }).waitFor();
  }
  async function invite(page, code) {
    await search(page, code);
    await page.getByRole("button", { name: "送出邀請", exact: true }).click();
    await page.locator(".friend-add-dialog[open]").waitFor({ state: "hidden" });
    await page.locator(".friend-loading").waitFor({ state: "hidden" });
  }
  await nav(a, "好友");
  await nav(b, "好友");
  assert.match(
    await a.locator(".friend-own-code strong").textContent(),
    /HP-AAAAAAAA/,
  );
  assert.match(
    await b.locator(".friend-own-code strong").textContent(),
    /HP-BBBBBBBB/,
  );
  for (const name of [
    "今日習慣",
    "習慣設定",
    "活動紀錄",
    "習慣統計",
    "心情日記",
    "好友",
  ]) {
    assert.equal(
      await a
        .locator(".mobile-tabs")
        .getByRole("button", { name, exact: true })
        .count(),
      1,
    );
  }
  await search(a, "HP-UNKNOWN");
  await a.locator(".friend-dialog-error").waitFor();
  assert.match(await a.locator(".friend-dialog-error").textContent(), /找不到/);
  await a.keyboard.press("Escape");
  await search(a, "HP-AAAAAAAA");
  await a.locator(".friend-dialog-error").waitFor();
  assert.match(await a.locator(".friend-dialog-error").textContent(), /自己/);
  await a.keyboard.press("Escape");
  await invite(a, "HP-BBBBBBBB");
  await section(a, "已送出的邀請").getByText("小芽", { exact: true }).waitFor();
  const rejectedId = friends.rows[0].id;
  await refresh(b);
  await section(b, "收到的邀請")
    .getByRole("button", { name: "拒絕", exact: true })
    .click();
  await b.getByText("已拒絕好友邀請。", { exact: true }).waitFor();
  await refresh(a);
  await invite(a, "HP-BBBBBBBB");
  assert.notEqual(
    friends.rows[0].id,
    rejectedId,
    "D's re-invite contract issues a new relationship ID",
  );
  await refresh(b);
  await section(b, "收到的邀請")
    .getByRole("button", { name: "接受", exact: true })
    .click();
  await section(b, "我的好友").getByText("小葉", { exact: true }).waitFor();
  await refresh(a);
  await section(a, "我的好友").getByText("小芽", { exact: true }).waitFor();
  cloud.profiles.get(fixtureUsers[1].id).nickname =
    "小芽 <img src=x onerror=alert(1)>";
  await a.reload();
  await idle(a);
  await nav(a, "好友");
  await section(a, "我的好友")
    .getByText("小芽 <img src=x onerror=alert(1)>", { exact: true })
    .waitFor();
  assert.equal(await a.locator(".friend-workspace img").count(), 0);
  for (const width of [320, 390, 768, 1440]) {
    await a.setViewportSize({ width, height: 950 });
    assert.ok(
      await a.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
      `friends at ${width}px`,
    );
    if ([390, 1440].includes(width))
      await a.screenshot({
        path: `${artifacts}/friends-${width}.png`,
        fullPage: true,
      });
  }
  a.once("dialog", (d) => d.accept());
  await section(a, "我的好友")
    .getByRole("button", { name: "移除好友", exact: true })
    .click();
  await a.getByText("已移除好友。", { exact: true }).waitFor();
  await invite(a, "HP-BBBBBBBB");
  await refresh(b);
  await section(b, "收到的邀請")
    .getByRole("button", { name: "接受", exact: true })
    .click();
  await section(b, "我的好友").getByText("小葉", { exact: true }).waitFor();
  friends.fail = true;
  await refresh(a);
  await a.locator(".friend-alert").waitFor();
  friends.fail = false;
  await refresh(a);
  await section(a, "我的好友").getByText(/小芽/).waitFor();
  // Closing and reopening the search dialog must not let an older response
  // replace the newer code's result.
  let releaseOld;
  const oldGate = new Promise((r) => {
    releaseOld = r;
  });
  friends.searchGate = (code) => (code === "HP-BBBBBBBB" ? oldGate : null);
  await a.getByRole("button", { name: "新增好友", exact: true }).click();
  await a.locator("#friend-code-input").fill("HP-BBBBBBBB");
  const oldRequest = a.waitForRequest((r) =>
    r.url().endsWith("/rpc/search_user_by_friend_code"),
  );
  await a.getByRole("button", { name: "查詢好友", exact: true }).click();
  await oldRequest;
  await a.keyboard.press("Escape");
  await search(a, "HP-UNKNOWN");
  await a.locator(".friend-dialog-error").waitFor();
  const oldResponse = a.waitForResponse(
    (r) =>
      r.url().endsWith("/rpc/search_user_by_friend_code") &&
      r.request().postDataJSON().p_friend_code === "HP-BBBBBBBB",
  );
  releaseOld();
  await oldResponse;
  await a.waitForTimeout(50);
  assert.equal(await a.locator(".friend-search-result").count(), 0);
  assert.equal(
    await a.locator("#friend-code-input").inputValue(),
    "HP-UNKNOWN",
  );
  await a.keyboard.press("Escape");
  let release;
  friends.searchGate = new Promise((r) => {
    release = r;
  });
  await a.getByRole("button", { name: "新增好友", exact: true }).click();
  await a.locator("#friend-code-input").fill("HP-BBBBBBBB");
  const pending = a.waitForRequest((r) =>
    r.url().endsWith("/rpc/search_user_by_friend_code"),
  );
  await a.getByRole("button", { name: "查詢好友", exact: true }).click();
  await pending;
  await a.keyboard.press("Escape");
  await nav(a, "習慣統計");
  release();
  friends.searchGate = null;
  assert.equal(await a.locator(".friend-add-dialog").count(), 0);
  assert.equal(await a.locator(".habit-stats-page").count(), 1);
  await nav(a, "心情日記");
  await a.getByRole("button", { name: "寫下心情", exact: true }).waitFor();

  // Exercise both modal types with a non-default credited amount. No browser
  // code can create a food transaction; only the fixture server issues awards.
  cloud.rewardAmount = 13;
  const pets = createPetBackend();
  await installPetApi(first.context, pets);
  const owner = petAccount(pets, fixtureUsers[0].id);
  pets.rules.feedCost = 25;
  pets.rules.rewardFood = cloud.rewardAmount;
  await a.setViewportSize({ width: 390, height: 844 });
  await nav(a, "今日習慣");
  const records = await cloud.services.get(fixtureUsers[0].id).listHabits();
  const book = records.find((h) => h.goal.type === "quantity");
  async function record(id, amount, time) {
    await a.locator(`.completion-mark[data-id="${id}"]`).click();
    if (amount != null) await a.locator("[name=quantity]").fill(String(amount));
    await a.locator("[name=occurredAt]").fill(`2026-12-10T${time}`);
    await a.locator("#activity-form [type=submit]").click();
    await a
      .locator('.modal-layer [role="dialog"]')
      .waitFor({ state: "hidden" });
    await idle(a);
  }
  const gift = a.locator(".habit-reward-dialog[open]");
  await record(book.id, 25, "09:00");
  assert.equal(await gift.count(), 0);
  assert.equal(pets.calls.length, 0, "no balance lookup for partial progress");
  owner.foodBalance = 15; // Server balance includes two previously unspent portions.
  await record(book.id, 35, "09:35");
  await gift.waitFor();
  assert.match(
    await gift.locator(".reward-prize-amount").textContent(),
    /\+13/,
  );
  assert.equal(await a.locator(".daily-completion-dialog[open]").count(), 0);
  const balance = gift.locator(".reward-prize p");
  await balance.getByText("還差 10 份就能餵一餐").waitFor();
  assert.match(await balance.textContent(), /共有 15 份飼料，每餐需要 25 份/);
  await a.waitForTimeout(650);
  await a.screenshot({ path: `${artifacts}/reward-mobile.png` });
  await a.getByRole("button", { name: "開心收下！", exact: true }).click();
  await gift.waitFor({ state: "hidden" });
  await record(book.id, 5, "10:00");
  assert.equal(
    await gift.count(),
    0,
    "extra quantity does not repeat the award",
  );
  for (const [i, habit] of records
    .filter((h) => h.goal.type === "check")
    .entries()) {
    owner.foodBalance += cloud.rewardAmount;
    pets.failOverview = i === 1;
    await record(habit.id, null, `10:${10 + i * 10}`);
    await gift.waitFor();
    if (pets.failOverview) {
      await balance.getByText(/飼料已入帳，暫時讀不到餘額/).waitFor();
    } else {
      await balance
        .getByText(i === 0 ? "目前夠餵 1 餐" : "目前夠餵 2 餐")
        .waitFor();
    }
    assert.equal(
      await a.locator(".daily-completion-dialog[open]").count(),
      0,
      "no stacked reward/completion modals",
    );
    await a.getByRole("button", { name: "開心收下！", exact: true }).click();
    await gift.waitFor({ state: "hidden" });
  }
  await a.locator(".daily-completion-dialog[open]:not(.is-pending)").waitFor();
  assert.deepEqual(await a.locator(".streak-number-reel b").allTextContents(), [
    "0",
    "1",
  ]);
  await a.getByRole("button", { name: "收下今天的成就", exact: true }).click();
  assert.ok(pets.calls.every((call) => call.name === "get_pet_overview"));
  cloud.fail = "/food_transactions";
  await record(book.id, 5, "11:00");
  assert.equal(await gift.count(), 0);
  assert.equal(
    (await cloud.services.get(fixtureUsers[0].id).listActivities()).length,
    7,
    "reward read failure never loses a saved activity",
  );
  cloud.fail = null;
  const foodReads = cloud.calls.filter((c) =>
    c.path.endsWith("/food_transactions"),
  );
  assert.ok(foodReads.length > 0);
  assert.ok(
    cloud.calls
      .filter((c) => c.path.endsWith("/food_transactions"))
      .every((c) => c.method === "GET"),
  );
  await nav(a, "好友");
  await a.getByRole("button", { name: "新增好友", exact: true }).click();
  const logout = await first.context.newPage();
  await logout.goto(`${base}/auth-preview.html#profile`);
  await logout.locator("#logout-button").click();
  await a.locator(".habit-workspace").waitFor({ state: "hidden" });
  assert.equal(
    await a
      .locator(
        ".friend-add-dialog,.habit-reward-dialog,.daily-completion-dialog",
      )
      .count(),
    0,
  );
  assert.deepEqual(errors, []);
  console.log(
    "PASS: two-account friends, reject/re-invite/new IDs, accept/remove, persisted escaped nicknames, read failure/retry, cancelled search/logout cleanup, 320–1440px, actual reward amount, no duplicate or stacked modals, retained A statistics/journals/completion.",
  );
  await first.context.unrouteAll({ behavior: "ignoreErrors" });
  await second.context.unrouteAll({ behavior: "ignoreErrors" });
  await first.context.close();
  await second.context.close();
} finally {
  await browser?.close();
  server?.kill("SIGTERM");
}
