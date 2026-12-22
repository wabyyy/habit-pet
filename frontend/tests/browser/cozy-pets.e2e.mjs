import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { spawn } from "node:child_process";
import { chromium } from "playwright";
import { mockAuth, fixtureUsers } from "./auth-fixture.mjs";
import { createPetBackend, installPetApi, petAccount } from "./pet-fixture.mjs";
const base = process.env.QA_BASE_URL || "http://127.0.0.1:5173";
const out = process.env.QA_ARTIFACT_DIR || "/tmp/habit-pet-cloud-pets";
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
  const backend = createPetBackend();
  const a = petAccount(backend, fixtureUsers[0].id);
  a.foodBalance = 60;
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    locale: "zh-TW",
  });
  await mockAuth(context);
  await installPetApi(context, backend);
  const page = await context.newPage(),
    errors = [];
  page.setDefaultTimeout(15000);
  page.on("pageerror", (e) => errors.push(e.message));
  const old = JSON.stringify({
    speciesId: "cat",
    name: "舊展示",
    totalExp: 9999,
  });
  await context.addInitScript(
    ({ key, old }) => {
      localStorage.setItem("habit-pet-b-pet-demo-v1", old);
      localStorage.setItem(key, old);
    },
    { key: `habit-pet-b-pet-demo-v1:user:${fixtureUsers[0].id}`, old },
  );
  await page.goto(`${base}/pet-preview.html`);
  await page.locator("#login-form").waitFor();
  assert.equal(await page.locator(".pet-name").count(), 0);
  async function login(page, index) {
    await page.locator("[name=email]").fill(fixtureUsers[index].email);
    await page.locator("[name=password]").fill("fixture-password");
    await page.getByRole("button", { name: "登入", exact: true }).click();
    await page.locator(".habit-workspace").waitFor();
    await page
      .getByRole("link", { name: "小夥伴", exact: true })
      .first()
      .click();
  }
  await login(page, 0);
  await page.locator(".pet-grid").waitFor();
  assert.equal(
    await page.locator("#import-legacy-pet").count(),
    0,
    "demo progress cannot become earned cloud progress",
  );
  await page.locator('[data-pet="dog"]').click();
  await page.locator("#continue-adoption").click();
  await page.locator("#pet-name").fill("布丁");
  backend.dropAdoptResponse = true;
  await page.getByRole("button", { name: "確認領養", exact: true }).click();
  await page.getByRole("button", { name: "重試確認這次領養" }).waitFor();
  assert.equal(
    await page.locator("#pet-name").evaluate((e) => e.readOnly),
    true,
  );
  await page.getByRole("button", { name: "重試確認這次領養" }).click();
  await page.locator(".pet-name h2").waitFor();
  assert.equal(
    a.pets.length,
    1,
    "lost adoption response retries the same request exactly once",
  );
  const adoptionCalls = backend.calls.filter((c) => c.name === "adopt_pet");
  assert.equal(
    adoptionCalls[0].args.p_request_id,
    adoptionCalls[1].args.p_request_id,
  );
  assert.equal(a.pets[0].experience, 0);
  assert.equal(
    await page.locator("[data-stage][data-locked]:disabled").count(),
    2,
  );
  assert.equal(await page.locator("#add-demo-exp").count(), 0);
  assert.equal(await page.locator("#refill-demo-food").count(), 0);
  assert.equal(
    await page.evaluate(() => localStorage.getItem("habit-pet-b-pet-demo-v1")),
    old,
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
  // A server-side change is read back; growth never comes from local +25 math.
  a.pets[0].experience = 190;
  await page.locator("#refresh-pet").click();
  await page.waitForFunction(() =>
    document.querySelector(".exp-label strong")?.textContent.startsWith("90"),
  );
  await page.clock.install();
  await page.locator("#pet-touch").click();
  assert.equal(await page.locator("#pet-touch").isDisabled(), true);
  assert.equal(
    await page
      .locator("#pet-touch")
      .evaluate((e) => getComputedStyle(e).opacity),
    "1",
    "the dog remains opaque while petting disables repeated clicks",
  );
  assert.equal(
    await page
      .locator(".pet-motion-body")
      .evaluate((e) => getComputedStyle(e).animationName),
    "puppy-greeting",
  );
  await page.clock.runFor(1850);
  const bowl = await page.locator(".pet-bowl").boundingBox();
  let release;
  backend.feedGate = new Promise((r) => (release = r));
  await page.locator("#feed-pet").click();
  await page.waitForFunction(
    () => document.querySelector("#feed-pet")?.disabled,
  );
  assert.equal(
    await page
      .locator("#feed-pet")
      .evaluate((e) => getComputedStyle(e).opacity),
    "0.65",
    "ordinary disabled controls retain their busy appearance",
  );
  await page.evaluate(() =>
    document
      .querySelector("#feed-pet")
      .dispatchEvent(new MouseEvent("click", { bubbles: true })),
  );
  assert.notEqual(
    await page.locator(".pet-scene").getAttribute("data-action"),
    "eating",
    "animation waits for server confirmation",
  );
  release();
  backend.feedGate = null;
  await page.waitForFunction(
    () => document.querySelector(".pet-scene")?.dataset.phase === "approach",
  );
  assert.equal(
    await page
      .locator("#pet-touch")
      .evaluate((e) => getComputedStyle(e).opacity),
    "1",
    "feeding also keeps the pet opaque while interaction is locked",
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
  assert.deepEqual(await page.locator(".pet-bowl").boundingBox(), bowl);
  await page.clock.runFor(3600);
  assert.equal(a.foodBalance, 40);
  assert.equal(a.pets[0].experience, 205);
  assert.equal(await page.locator('[data-stage="young"]').isEnabled(), true);
  assert.equal(await page.locator('[data-stage="adult"]').isDisabled(), true);
  assert.equal(a.feedings.size, 1, "rapid clicks cannot send another charge");
  assert.equal(
    await page.locator(".pet-touch").getAttribute("data-growth"),
    "young",
  );
  assert.match(await page.locator(".pet-message").textContent(), /升到 Lv. 3/);
  assert.match(
    await page.locator(".exp-label").textContent(),
    /5\s*\/ 100 EXP/,
  );
  // A committed request with a lost HTTP response must reuse its request ID.
  backend.dropFeedResponse = true;
  await page.locator("#feed-pet").click();
  await page.getByRole("button", { name: "重試確認這次餵食" }).waitFor();
  assert.notEqual(
    await page.locator(".pet-scene").getAttribute("data-action"),
    "eating",
  );
  await page.getByRole("button", { name: "重試確認這次餵食" }).click();
  await page.waitForFunction(
    () => document.querySelector(".pet-scene")?.dataset.phase === "approach",
  );
  await page.clock.runFor(4700);
  assert.equal(a.feedings.size, 2);
  assert.equal(a.foodBalance, 20);
  assert.equal(a.pets[0].experience, 220);
  const feeds = backend.calls.filter((c) => c.name === "feed_pet");
  assert.equal(feeds.at(-1).args.p_request_id, feeds.at(-2).args.p_request_id);
  backend.rejectFeed = true;
  await page.locator("#feed-pet").click();
  await page.waitForFunction(() =>
    document.querySelector(".pet-message")?.textContent.includes("飼料不夠"),
  );
  assert.equal(a.feedings.size, 2);
  assert.equal(a.pets[0].experience, 220);
  assert.notEqual(
    await page.locator(".pet-scene").getAttribute("data-action"),
    "eating",
  );
  backend.rejectFeed = false;
  await page.locator("#refresh-pet").click();
  await page.waitForFunction(
    () => document.querySelector(".pet-message")?.textContent === "",
  );
  // Another device/account context has no pet localStorage, but reads the same cloud pet.
  const device = await browser.newContext({
    viewport: { width: 390, height: 844 },
  });
  await mockAuth(device);
  await installPetApi(device, backend);
  const second = await device.newPage();
  second.setDefaultTimeout(15000);
  await second.goto(`${base}/pet-preview.html`);
  await login(second, 0);
  await second.locator(".pet-name h2").waitFor();
  assert.equal(await second.locator(".pet-name h2").textContent(), "布丁");
  assert.match(
    await second.locator(".exp-label").textContent(),
    /20\s*\/ 100 EXP/,
  );
  assert.equal(
    await second.evaluate(() =>
      localStorage.getItem("habit-pet-b-pet-demo-v1"),
    ),
    null,
  );
  await second.getByRole("button", { name: "登出", exact: true }).click();
  await second.locator("#login-form").waitFor();
  await login(second, 1);
  await second.locator(".pet-grid").waitFor();
  assert.equal(
    await second.locator(".pet-name").count(),
    0,
    "another account has no access to the first account's pet",
  );
  await device.close();
  for (const width of [320, 375, 390, 560, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    assert.ok(
      (await page.evaluate(() => document.documentElement.scrollWidth)) <=
        width + 1,
      `dog overflow ${width}`,
    );
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: `${out}/dog-mobile.png`,
    fullPage: true,
    animations: "disabled",
  });
  backend.failOverview = true;
  await page.locator("#refresh-pet").click();
  await page.waitForFunction(() =>
    document.querySelector(".pet-message")?.textContent.includes("上次讀取"),
  );
  assert.equal(await page.locator("#feed-pet").isDisabled(), true);
  backend.failOverview = false;
  await page.locator("#refresh-pet").click();
  await page.waitForFunction(
    () => !document.querySelector("#feed-pet")?.disabled,
  );
  // Confirm current server rules, including non-default EXP denominators.
  backend.rules.experiencePerLevel = 80;
  backend.rules.feedExperience = 23;
  await page.locator("#refresh-pet").click();
  await page.waitForFunction(() =>
    document.querySelector(".exp-label")?.textContent.includes("/ 80 EXP"),
  );
  await page.locator("#new-adoption").click();
  await page.locator('[data-pet="cat"]').click();
  await page.locator("#continue-adoption").click();
  await page.locator("#pet-name").fill("<b>麻糬</b>");
  await page.getByRole("button", { name: "確認領養", exact: true }).click();
  await page.locator(".pet-name h2").waitFor();
  assert.equal(await page.locator(".pet-name h2").textContent(), "<b>麻糬</b>");
  assert.equal(await page.locator(".pet-name h2 b").count(), 0);
  a.pets[1].name = "小麻糬";
  await page.locator("#refresh-pet").click();
  await page.waitForFunction(
    () => document.querySelector(".pet-name h2")?.textContent === "小麻糬",
  );
  assert.equal(await page.locator("#pet-choice option").count(), 2);
  await page.locator("#pet-touch").click();
  assert.equal(await page.locator("#pet-touch").isDisabled(), true);
  assert.equal(
    await page
      .locator("#pet-touch")
      .evaluate((e) => getComputedStyle(e).opacity),
    "1",
    "the cat remains opaque throughout its petting animation",
  );
  assert.equal(
    await page
      .locator(".pet-motion-body")
      .evaluate((e) => getComputedStyle(e).animationName),
    "pet-nuzzle",
  );
  await page.clock.runFor(1850);
  const locked = page.locator("[data-stage][data-locked]:disabled");
  assert.equal(await locked.count(), 2, "petting cannot unlock stages");
  assert.equal(
    await locked
      .first()
      .locator(".cat-sprite")
      .evaluate((el) => getComputedStyle(el).filter),
    "brightness(0)",
  );
  await page
    .locator(".growth-stages")
    .screenshot({ path: out + "/silhouettes.png" });
  // A server refresh unlocks only stages already earned by this pet.
  a.pets[1].experience = 4 * backend.rules.experiencePerLevel;
  await page.locator("#refresh-pet").click();
  await page.waitForSelector('[data-stage="adult"][aria-pressed="true"]');
  assert.equal(await locked.count(), 0);
  for (const stage of ["adult", "young", "baby"]) {
    await page.locator(`[data-stage="${stage}"]`).click();
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const bounds = await page.evaluate(() => {
        const outer = document.querySelector(".pet-pose>.cat-sprite>svg"),
          crop = outer.querySelector("svg"),
          room = document.querySelector(".pet-scene").getBoundingClientRect();
        const point = new DOMPoint(
          crop.x.baseVal.value,
          crop.y.baseVal.value,
        ).matrixTransform(outer.getScreenCTM());
        return {
          top: point.y - room.top,
          width: document.documentElement.scrollWidth,
        };
      });
      assert.ok(bounds.top > 1, `${stage} ears clipped at ${width}`);
      assert.ok(bounds.width <= width + 1);
    }
  }
  assert.equal(
    await page.locator("#feed-pet").isDisabled(),
    true,
    "previewing a past appearance cannot change earned growth",
  );
  await page.locator("#current-stage").click();
  a.pets[1].experience = 0;
  await page.locator("#refresh-pet").click();
  await page.waitForSelector('[data-stage="baby"][aria-pressed="true"]');
  assert.equal(await locked.count(), 2);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: `${out}/cat-mobile.png`,
    fullPage: true,
    animations: "disabled",
  });
  await page.locator("#feed-pet").click();
  await page.waitForFunction(
    () => document.querySelector(".pet-scene")?.dataset.phase === "approach",
  );
  await page.locator("[data-motion-toggle]").click();
  await page.clock.runFor(30);
  assert.equal(
    await page.locator("#feed-pet").isDisabled(),
    true,
    "confirmed feed exhausted real balance; no demo refill exists",
  );
  assert.equal(a.foodBalance, 0);
  assert.equal(a.pets[1].experience, 23);
  // A second tab signs out during a pending write. Its late response cannot
  // remount private content or restart the feeding animation.
  a.foodBalance = 20;
  await page.locator("#refresh-pet").click();
  await page.waitForFunction(
    () => !document.querySelector("#feed-pet")?.disabled,
  );
  let releaseLate;
  backend.feedGate = new Promise((resolve) => (releaseLate = resolve));
  await page.locator("#feed-pet").click();
  await page.waitForFunction(() =>
    document.querySelector("#feed-pet")?.textContent.includes("正在確認"),
  );
  const other = await context.newPage();
  await other.goto(`${base}/auth-preview.html#profile`);
  await other.locator("#logout-button").click();
  await page.locator("#login-form").waitFor();
  releaseLate();
  backend.feedGate = null;
  await page.clock.runFor(100);
  assert.equal(await page.locator(".pet-name").count(), 0);
  assert.deepEqual(errors, []);
  assert.ok(
    backend.calls
      .filter((c) => ["feed_pet", "adopt_pet"].includes(c.name))
      .every(
        (c) =>
          !Object.keys(c.args).some(
            (key) => key.includes("user") || key.includes("owner"),
          ),
      ),
  );
  console.log(
    "PASS: shared SDK + HTTP pet contract; cloud adoption/feeding, lost-response idempotency, server growth/rules, cross-device and two-account reads, rejected writes, logout, preserved demo data and responsive approved art. No real accounts, mail or database writes. Artifacts:",
    out,
  );
} finally {
  await browser?.close();
  server?.kill();
}
