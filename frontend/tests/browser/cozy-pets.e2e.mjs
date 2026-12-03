import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { spawn } from "node:child_process";
import { chromium } from "playwright";
import { mockAuth, fixtureUsers } from "./auth-fixture.mjs";
const base = process.env.QA_BASE_URL || "http://127.0.0.1:5173";
const out = process.env.QA_ARTIFACT_DIR || "/tmp/habit-pet-cozy";
const server = process.env.QA_BASE_URL
  ? null
  : spawn(process.execPath, ["scripts/dev.mjs"], { stdio: "pipe" });
await mkdir(out, { recursive: true });
let browser;
try {
  for (let n = 0; server && n < 80; n++) {
    try {
      if ((await fetch(base)).ok) break;
    } catch {}
    if (n === 79) throw new Error("Pet preview did not start");
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  browser = await chromium.launch({
    headless: true,
    executablePath:
      process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || "/usr/bin/chromium",
  });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    locale: "zh-TW",
  });
  const auth = await mockAuth(context),
    page = await context.newPage(),
    errors = [],
    failed = [];
  page.setDefaultTimeout(15000);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", (r) => {
    if (r.status() >= 400 && new URL(r.url()).origin === new URL(base).origin)
      failed.push(r.url());
  });
  const original = JSON.stringify({
    speciesId: "dog",
    name: "舊布丁",
    totalExp: 175,
    mood: "sleepy",
  });
  await context.addInitScript((value) => {
    if (!localStorage.getItem("habit-pet-b-pet-demo-v1"))
      localStorage.setItem("habit-pet-b-pet-demo-v1", value);
  }, original);
  await page.goto(`${base}/pet-preview.html`);
  await page.locator("#login-form").waitFor();
  assert.equal(
    await page.locator(".pet-selection").count(),
    0,
    "pet data is not rendered before Auth verification",
  );
  assert.equal(
    await page.locator("[name=email]").getAttribute("readonly"),
    null,
    "the real login is editable",
  );
  async function login(index) {
    await page.locator("[name=email]").fill(fixtureUsers[index].email);
    await page.locator("[name=password]").fill("fixture-password");
    await page.getByRole("button", { name: "登入", exact: true }).click();
    await page.locator(".habit-workspace").waitFor();
    await page
      .getByRole("link", { name: "小夥伴", exact: true })
      .first()
      .click();
    await page.locator("#pet-main").waitFor();
  }
  await login(0);
  await page.getByRole("button", { name: "匯入舊版展示寵物" }).click();
  assert.equal(await page.locator(".pet-name h2").textContent(), "舊布丁");
  assert.equal(
    await page.locator(".pet-pose .cat-sprite").getAttribute("data-pose"),
    "napping",
  );
  assert.equal(
    await page.evaluate(() => localStorage.getItem("habit-pet-b-pet-demo-v1")),
    original,
    "legacy demo is never deleted or silently reassigned",
  );
  for (const [mood, pose] of [
    ["normal", "idle"],
    ["happy", "petted"],
    ["sleepy", "napping"],
  ]) {
    await page.locator(`[data-mood="${mood}"]`).click();
    assert.equal(
      await page.locator(".pet-pose .cat-sprite").getAttribute("data-pose"),
      pose,
    );
  }
  await page.locator('[data-mood="normal"]').click();
  await page.clock.install();
  await page.locator("#pet-touch").click();
  assert.equal(
    await page.locator(".pet-scene").getAttribute("data-species"),
    "dog",
  );
  assert.equal(
    await page
      .locator(".pet-motion-body")
      .evaluate((e) => getComputedStyle(e).animationName),
    "puppy-greeting",
  );
  await page.clock.runFor(1850);
  const bowl = await page.locator(".pet-bowl").boundingBox();
  await page.locator("#feed-pet").click();
  await page.evaluate(() =>
    document
      .querySelector("#feed-pet")
      .dispatchEvent(new MouseEvent("click", { bubbles: true })),
  );
  assert.equal(
    await page.locator(".pet-scene").getAttribute("data-phase"),
    "approach",
  );
  assert.equal(
    await page.locator(".pet-pose .cat-sprite").getAttribute("data-pose"),
    "walking",
  );
  await page.clock.runFor(1010);
  assert.equal(
    await page.locator(".pet-scene").getAttribute("data-phase"),
    "meal",
  );
  assert.equal(
    await page.locator(".pet-pose .cat-sprite").getAttribute("data-pose"),
    "eating",
  );
  assert.deepEqual(await page.locator(".pet-bowl").boundingBox(), bowl);
  await page.clock.runFor(3560);
  assert.equal(await page.locator("#feed-pet").isEnabled(), true);
  const key = `habit-pet-b-pet-demo-v1:user:${fixtureUsers[0].id}`;
  const data = await page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key)),
    key,
  );
  assert.equal(
    data.totalExp,
    200,
    "one feed adds B's 25 demo EXP exactly once",
  );
  assert.equal(data.demoFood, 11);
  assert.equal(
    await page.locator(".pet-touch").getAttribute("data-growth"),
    "young",
  );
  await page.reload();
  await page.locator(".pet-name h2").waitFor();
  assert.equal(await page.locator(".pet-name h2").textContent(), "舊布丁");
  await page.locator("#rename-pet").click();
  await page.locator("#pet-rename").fill("<b>布丁</b>");
  await page.getByRole("button", { name: "儲存名字" }).click();
  assert.equal(await page.locator(".pet-name h2").textContent(), "<b>布丁</b>");
  assert.equal(await page.locator(".pet-name h2 b").count(), 0);
  await page.locator("#rename-pet").click();
  await page.locator("#pet-rename").fill("布丁");
  await page.getByRole("button", { name: "儲存名字" }).click();
  const widths = [320, 375, 390, 560, 768, 1024, 1440];
  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 });
    assert.ok(
      (await page.evaluate(() => document.documentElement.scrollWidth)) <=
        width + 1,
      `dog layout overflows at ${width}`,
    );
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => scrollTo(0, 0));
  await page.screenshot({
    path: `${out}/dog-mobile.png`,
    fullPage: true,
    animations: "disabled",
  });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.screenshot({
    path: `${out}/dog-desktop.png`,
    fullPage: true,
    animations: "disabled",
  });
  const other = await context.newPage();
  await other.goto(`${base}/auth-preview.html#profile`);
  await other.locator("#logout-button").click();
  await page.locator("#login-form").waitFor();
  assert.equal(
    await page.locator(".pet-name").count(),
    0,
    "cross-tab logout clears the pet and its animation",
  );
  await other.close();
  await login(1);
  assert.equal(
    await page.locator(".pet-name").count(),
    0,
    "a second account cannot inherit the first account's local pet",
  );
  await page.locator('[data-pet="cat"]').click();
  await page.locator("#continue-adoption").click();
  await page.locator("#pet-name").fill("小麻糬");
  await page.getByRole("button", { name: "確認領養" }).click();
  assert.equal(await page.locator(".pet-name h2").textContent(), "小麻糬");
  await page.locator("#pet-touch").click();
  assert.equal(
    await page
      .locator(".pet-motion-body")
      .evaluate((e) => getComputedStyle(e).animationName),
    "pet-nuzzle",
  );
  await page.clock.runFor(1850);
  for (const stage of ["baby", "young", "adult"]) {
    await page.locator(`[data-stage="${stage}"]`).click();
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const clip = await page.evaluate(() => {
        const outer = document.querySelector(".pet-pose>.cat-sprite>svg"),
          crop = outer.querySelector("svg"),
          room = document.querySelector(".pet-scene").getBoundingClientRect();
        const p = new DOMPoint(
          crop.x.baseVal.value,
          crop.y.baseVal.value,
        ).matrixTransform(outer.getScreenCTM());
        return {
          top: p.y - room.top,
          scroll: document.documentElement.scrollWidth,
        };
      });
      assert.ok(clip.top > 1, `${stage} ears clipped at ${width}`);
      assert.ok(clip.scroll <= width + 1);
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => scrollTo(0, 0));
  await page.screenshot({
    path: `${out}/cat-mobile.png`,
    fullPage: true,
    animations: "disabled",
  });
  await page.locator("#feed-pet").click();
  await page.locator("[data-motion-toggle]").click();
  await page.clock.runFor(20);
  assert.equal(
    await page.locator("#feed-pet").isEnabled(),
    true,
    "pausing settles the feeding lifecycle",
  );
  await page.getByRole("button", { name: "登出", exact: true }).click();
  await page.locator("#login-form").waitFor();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.waitForFunction(
    () => document.querySelector("[data-motion-toggle]").disabled,
  );
  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 });
    assert.ok(
      (await page.evaluate(() => document.documentElement.scrollWidth)) <=
        width + 1,
      `login overflows at ${width}`,
    );
  }
  assert.deepEqual(errors, []);
  assert.deepEqual(failed, []);
  console.log(
    "PASS: real shared SDK with HTTP Auth fixtures; real B local pet persistence, legacy import, two-account separation, distinct species actions, lifecycle and responsive layouts. No real accounts, mail or database writes. Artifacts:",
    out,
  );
} finally {
  await browser?.close();
  server?.kill();
}
