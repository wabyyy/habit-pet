import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { spawn } from "node:child_process";
import { chromium } from "playwright";
import { mockAuth, fixtureSession, fixtureUsers } from "./auth-fixture.mjs";
const base = process.env.QA_BASE_URL || "http://127.0.0.1:5173";
const server = process.env.QA_BASE_URL
  ? null
  : spawn(process.execPath, ["scripts/dev.mjs"], { stdio: "pipe" });
const artifacts = process.env.QA_ARTIFACT_DIR || "/tmp/habit-pet-ab";
await mkdir(artifacts, { recursive: true });
let browser;
try {
  for (let n = 0; server && n < 80; n++) {
    try {
      if ((await fetch(base)).ok) break;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 100));
    if (n === 79) throw Error("Preview did not start");
  }
  browser = await chromium.launch({
    headless: true,
    executablePath:
      process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || "/usr/bin/chromium",
  });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1050 },
    locale: "zh-TW",
    timezoneId: "Asia/Taipei",
  });
  const state = await mockAuth(context);
  const page = await context.newPage(),
    errors = [];
  page.setDefaultTimeout(12000);
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(base);
  await page.locator("#login-form").waitFor();
  assert.equal(await page.locator(".habit-workspace").count(), 0);
  await page.screenshot({
    path: `${artifacts}/login-desktop.png`,
    fullPage: true,
  });
  await page.locator("[data-motion-toggle]").click();
  assert.equal(
    await page
      .locator(".meadow-flight")
      .evaluate((el) => getComputedStyle(el).animationPlayState),
    "paused",
  );
  await page.locator("[data-motion-toggle]").click();
  await page.getByRole("link", { name: "建立新帳號" }).click();
  await page.locator("[name=email]").fill("new@example.test");
  await page.locator("[name=password]").fill("fixture-password");
  await page.locator("[name=confirmPassword]").fill("fixture-password");
  await page.locator("[name=agree]").check();
  await page.getByRole("link", { name: "使用條款", exact: true }).click();
  await page.getByRole("heading", { name: "使用條款", exact: true }).waitFor();
  assert.equal(await page.locator(".legal-paper section").count(), 7);
  await page.getByRole("link", { name: "隱私權政策" }).click();
  await page
    .getByRole("heading", { name: "隱私權政策", exact: true })
    .waitFor();
  assert.equal(await page.locator(".legal-paper section").count(), 7);
  assert.equal(await page.evaluate(() => scrollY), 0);
  await page.getByRole("link", { name: "返回註冊頁面" }).click();
  assert.equal(
    await page.locator("[name=email]").inputValue(),
    "new@example.test",
  );
  assert.equal(
    await page.locator("[name=password]").inputValue(),
    "fixture-password",
  );
  assert.equal(await page.locator("[name=agree]").isChecked(), true);
  await page.getByRole("button", { name: "建立帳號", exact: true }).click();
  await page.waitForURL(/#verify-email$/);
  assert.equal(
    state.requested.find((request) => request.path.endsWith("/signup"))
      .redirectTo,
    `${base}/auth-preview.html`,
    "signup redirect must exactly match the configured URL without a fragment",
  );
  // Real SDK initialization from a synthetic confirmation response, without #login.
  const confirmation = fixtureSession();
  // A real email link visits Supabase and returns in a new document. A hash-only
  // goto on the current page would skip SDK initialization entirely.
  await page.goto("about:blank");
  await page.goto(
    `${base}/auth-preview.html#access_token=${confirmation.access_token}&refresh_token=${confirmation.refresh_token}&type=signup&expires_in=3600&token_type=bearer`,
  );
  await page.locator(".habit-row").first().waitFor();
  assert.ok(page.url().includes("/index.html"));
  await page.getByRole("button", { name: "登出", exact: true }).click();
  await page.locator("#login-form").waitFor();
  assert.equal(
    await page.evaluate(() =>
      JSON.stringify(localStorage).includes("fixture-password"),
    ),
    false,
  );
  await page.goto(`${base}/auth-preview.html#forgot-password`);
  state.mailRateLimited = true;
  await page.locator("[name=email]").fill(fixtureUsers[0].email);
  await page.locator("button[type=submit]").click();
  await page
    .getByRole("status")
    .filter({ hasText: "寄信次數已達上限" })
    .waitFor();
  assert.equal(
    state.requested.find((request) => request.path.endsWith("/recover"))
      .redirectTo,
    `${base}/auth-preview.html?mode=recovery`,
  );
  state.mailRateLimited = false;
  await page.goto(`${base}/auth-preview.html#reset-password`);
  assert.equal(await page.locator("#reset-password-form").count(), 0);
  await page.goto(`${base}/auth-preview.html#login`);
  const login = async (email) => {
    await page.locator("[name=email]").fill(email);
    await page.locator("[name=password]").fill("fixture-password");
    await page.getByRole("button", { name: "登入", exact: true }).click();
    await page.locator(".habit-row").first().waitFor();
  };
  state.rejectLogin = true;
  await page.locator("[name=email]").fill(fixtureUsers[0].email);
  await page.locator("[name=password]").fill("incorrect-password");
  await page.locator("button[type=submit]").click();
  await page.getByRole("status").filter({ hasText: "登入失敗" }).waitFor();
  assert.equal(await page.locator(".habit-workspace").count(), 0);
  state.rejectLogin = false;
  await login(fixtureUsers[0].email);
  const water = page.locator(".habit-row").filter({ hasText: "給自己一杯水" });
  await water.locator(".completion-mark").click();
  await page.getByRole("dialog").waitFor();
  await page.getByRole("button", { name: "完成並打勾", exact: true }).click();
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  const count = async (id) =>
    (await state.backend.services.get(id).listActivities()).length;
  assert.equal(await count(fixtureUsers[0].id), 1);
  await page.reload();
  await page.locator(".habit-row").first().waitFor();
  assert.equal(await count(fixtureUsers[0].id), 1);
  await page.getByRole("link", { name: "個人資料", exact: true }).click();
  await page.locator("#profile-form").waitFor();
  assert.equal(
    await page.locator("[name=email]").inputValue(),
    fixtureUsers[0].email,
  );
  assert.equal(await page.locator("[name=friendCode]").isEditable(), false);
  assert.equal(
    await page.locator("[name=friendCode]").inputValue(),
    "HP-AAAAAAAA",
  );
  assert.equal(
    await page.locator("[name=nickname]").inputValue(),
    fixtureUsers[0].nickname,
  );
  assert.equal(
    await page.locator("[name=timezone]").inputValue(),
    "Asia/Taipei",
  );
  await page.locator("[name=nickname]").fill("小葉的新日常");
  await page.locator("[name=timezone]").selectOption("Asia/Tokyo");
  state.failedProfileWrite = true;
  await page.getByRole("button", { name: "儲存個人資料" }).click();
  await page.getByRole("status").filter({ hasText: "儲存失敗" }).waitFor();
  assert.equal(
    state.backend.profiles.get(fixtureUsers[0].id).nickname,
    fixtureUsers[0].nickname,
  );
  assert.equal(
    await page.locator("[name=nickname]").inputValue(),
    "小葉的新日常",
  );
  state.failedProfileWrite = false;
  await page.getByRole("button", { name: "儲存個人資料" }).click();
  await page.getByRole("status").filter({ hasText: "已儲存" }).waitFor();
  const beforeReload = state.requested.length;
  await page.reload();
  await page.locator("#profile-form").waitFor();
  assert.ok(
    state.requested
      .slice(beforeReload)
      .some(
        (request) =>
          request.path === "/rest/v1/profiles" && request.method === "GET",
      ),
  );
  assert.equal(
    await page.locator("[name=nickname]").inputValue(),
    "小葉的新日常",
  );
  assert.equal(
    await page.locator("[name=timezone]").inputValue(),
    "Asia/Tokyo",
  );

  state.failedProfileRead = true;
  await page.reload();
  await page.getByRole("heading", { name: "無法載入個人資料" }).waitFor();
  assert.equal(await page.locator("#profile-form").count(), 0);
  state.failedProfileRead = false;
  await page.getByRole("button", { name: "再試一次" }).click();
  await page.locator("#profile-form").waitFor();
  assert.equal(
    await page.locator("[name=nickname]").inputValue(),
    "小葉的新日常",
  );
  assert.equal(
    await page.locator("[name=timezone]").inputValue(),
    "Asia/Tokyo",
  );
  assert.equal(
    await page.locator("[name=friendCode]").inputValue(),
    "HP-AAAAAAAA",
  );
  await page.getByRole("link", { name: "回到今日習慣" }).click();
  await page.locator(".habit-row").first().waitFor();
  assert.equal(
    await page.locator(".account-profile").textContent(),
    "小葉的新日常",
  );
  await page.screenshot({
    path: `${artifacts}/today-desktop.png`,
    fullPage: true,
  });
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 950 });
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
      `overflow at ${width}`,
    );
    if (width === 390)
      await page.screenshot({
        path: `${artifacts}/today-mobile.png`,
        fullPage: true,
      });
  }
  await page.getByRole("button", { name: "登出", exact: true }).click();
  await page.locator("#login-form").waitFor();
  await login(fixtureUsers[1].email);
  assert.equal(await count(fixtureUsers[1].id), 0);
  assert.equal(await count(fixtureUsers[0].id), 1);
  await page.getByRole("link", { name: "個人資料", exact: true }).click();
  await page.locator("#profile-form").waitFor();
  assert.equal(
    await page.locator("[name=nickname]").inputValue(),
    fixtureUsers[1].nickname,
  );
  assert.equal(
    await page.locator("[name=friendCode]").inputValue(),
    "HP-BBBBBBBB",
  );
  assert.equal(
    await page.locator("[name=timezone]").inputValue(),
    "Asia/Taipei",
  );
  await page.getByRole("button", { name: "登出帳號" }).click();
  await page.locator("#login-form").waitFor();
  await page.goto(`${base}/auth-preview.html#profile`);
  await page.waitForURL(/#login$/);
  assert.equal(await page.locator("#profile-form").count(), 0);
  await login(fixtureUsers[0].email);
  assert.equal(await count(fixtureUsers[0].id), 1);
  const other = await context.newPage();
  await other.goto(`${base}/auth-preview.html#profile`);
  await other.locator("#profile-form").waitFor();
  await other.getByRole("button", { name: "登出帳號" }).click();
  await page.locator("#login-form").waitFor();
  assert.equal(await page.locator(".habit-workspace").count(), 0);
  await other.close();
  await page.goto(
    `${base}/auth-preview.html?mode=recovery#error=access_denied&error_description=expired`,
  );
  await page.getByRole("heading", { name: "連結暫時無法使用" }).waitFor();
  assert.ok(!page.url().includes("error_description"));
  await page.getByRole("link", { name: "返回登入", exact: true }).click();
  await page.locator("#login-form").waitFor();
  const session = fixtureSession();
  await page.goto(
    `${base}/auth-preview.html?mode=recovery#access_token=${session.access_token}&refresh_token=${session.refresh_token}&type=recovery&expires_in=3600&token_type=bearer`,
  );
  await page.locator("#reset-password-form").waitFor();
  assert.ok(!page.url().includes("access_token"));
  await page.locator("[name=password]").fill("changed-fixture-password");
  await page.locator("[name=confirmPassword]").fill("changed-fixture-password");
  await page.locator("button[type=submit]").click();
  await page.locator("#login-form").waitFor();
  assert.equal(
    await page.evaluate(() => localStorage.getItem("habit-pet-auth")),
    null,
  );
  assert.deepEqual(errors, []);
  assert.ok(
    state.requested.some(
      (req) =>
        req.path === "/rest/v1/rpc/record_activity" && req.method === "POST",
    ),
    "activity check-in uses the C RPC",
  );
  assert.equal(
    state.requested.filter(
      (req) => req.path === "/rest/v1/profiles" && req.method === "PATCH",
    ).length,
    2,
    "profile writes include the failed save and its retry",
  );
  assert.equal(
    state.requested.filter(
      (req) => req.path === "/auth/v1/user" && req.method === "PUT",
    ).length,
    1,
    "only the password reset should write Auth user data",
  );
  assert.ok(
    !state.requested.some(
      (req) =>
        req.path.startsWith("/rest/") &&
        !["GET", "OPTIONS"].includes(req.method) &&
        !(req.method === "POST" && req.path.startsWith("/rest/v1/rpc/")) &&
        !(req.method === "PATCH" && req.path === "/rest/v1/profiles"),
    ),
    "habit and activity writes use RPCs; profile writes use the owner-scoped PATCH",
  );
  console.log(
    "PASS: A+B+C integration using HTTP Auth/REST fixtures; no real accounts, email or database writes. Artifacts:",
    artifacts,
  );
  await context.close();
} finally {
  await browser?.close();
  server?.kill();
}
