import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";
import { fixtureUsers, mockAuth } from "./auth-fixture.mjs";
import { createCloudBackend } from "./cloud-fixture.mjs";
import { createPetBackend, installPetApi, petAccount } from "./pet-fixture.mjs";

const base = process.env.QA_BASE_URL || "http://127.0.0.1:5173";
const out = process.env.QA_ARTIFACT_DIR || "/tmp/habit-pet-onboarding";
const server = process.env.QA_BASE_URL
  ? null
  : spawn(process.execPath, ["scripts/dev.mjs"], { stdio: "pipe" });
let browser;
try {
  await mkdir(out, { recursive: true });
  for (let n = 0; server && n < 80; n++) {
    try {
      if ((await fetch(base)).ok) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  browser = await chromium.launch({
    executablePath:
      process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || "/usr/bin/chromium",
  });
  for (const width of [390, 1360, 320]) {
    if (process.env.WIDTH && +process.env.WIDTH !== width) continue;
    const cloud = createCloudBackend({ seeded: false }),
      pets = createPetBackend();
    const ctx = await browser.newContext({
      viewport: { width, height: width === 320 ? 568 : 850 },
      locale: "zh-TW",
      colorScheme: "dark",
      reducedMotion: "reduce",
    });
    await mockAuth(ctx, { backend: cloud });
    await installPetApi(ctx, pets);
    const p = await ctx.newPage();
    const errors = [];
    p.on("pageerror", (e) => {
      errors.push(e.message);
      console.error(e.message);
    });
    p.setDefaultTimeout(7800);
    const click = (s) => p.locator(s).first().click();
    const shot = async (n) => {
      await p.waitForTimeout(160);
      await p.screenshot({ path: out + "/" + width + "-" + n + ".png" });
      const problems = await p.evaluate(() => {
        const r = (sel) => document.querySelector(sel)?.getBoundingClientRect();
        const [bubble, spot, skip] = [".coach", ".spot", ".skipfixed"].map(r);
        const overlaps = (a, b) =>
          a &&
          b &&
          a.left < b.right &&
          a.right > b.left &&
          a.top < b.bottom &&
          a.bottom > b.top;
        return [
          innerWidth + 1 < document.documentElement.scrollWidth
            ? "overflow"
            : "",
          overlaps(bubble, spot) ||
          overlaps(skip, spot) ||
          overlaps(skip, bubble)
            ? "overlap"
            : "",
          spot && (spot.top < 0 || spot.bottom > innerHeight + 1)
            ? "offscreen"
            : "",
        ].filter(Boolean);
      });
      assert.deepEqual(
        problems,
        [],
        width + " " + n + " " + problems.join(","),
      );
    };
    const step = async (n, tag = n) => {
      await p
        .locator(".bubble span")
        .filter({ hasText: new RegExp(n + " / 9") })
        .waitFor();
      await shot(tag);
    };
    try {
      await p.goto(base);
      await p.locator("[name=email]").fill(fixtureUsers[0].email);
      await p.locator("[name=password]").fill("fixture-password");
      await p.getByRole("button", { name: "登入", exact: true }).click();
      await p.waitForSelector(".welcome");
      await shot("welcome");
      if (width === 320) {
        await click(".skip");
        await p.reload();
        await p.waitForSelector(".new-habit");
        assert.equal(
          pets.calls.filter((c) => c.name === "adopt_pet").length,
          0,
        );
        await click(".tour-help");
      }
      if (width === 1360) await click("[data-pick=dog]");
      const name = width === 1360 ? "蛋捲" : "麻糬";
      await p.fill("[name=petName]", name);
      pets.dropAdoptResponse = width === 390;
      await click(".begin");
      if (width === 390) await p.getByText("重試確認這次領養").click();
      await step(1);
      assert.equal(await p.textContent(".bubble b"), name);
      const a = petAccount(pets, fixtureUsers[0].id);
      assert.equal(a.pets.length, 1);
      assert.equal(a.pets[0].typeCode, width === 1360 ? "dog" : "cat");
      const before = cloud.calls.length;
      await p.mouse.click(40, 30);
      assert.equal(await p.locator(".coach").count(), 1);
      await click(".new-habit");
      await step(2);
      assert.equal(await p.locator(".icon-option").count(), 9);
      assert.equal(await p.locator("[data-weekday]").count(), 7);
      assert.equal(await p.locator("[data-period-choice]").count(), 3);
      await p.fill("[name=name]", "走一小段路");
      await click("[data-icon=dumbbell]");
      await click("[data-period-choice=noon]");
      if (width === 1360) {
        await click("[data-goal=quantity]");
        await p.fill("[name=target]", "25");
        await p.selectOption("[name=unitId]", "min");
      }
      const current = await p.evaluate(
        () =>
          new Date(
            new Date().toLocaleString("en-US", { timeZone: "Asia/Taipei" }),
          ).getDay() || 7,
      );
      await click('[data-weekday="' + current + '"]');
      await click("#habit-form [type=submit]");
      await step(3);
      const check = width === 1360 ? "sample" : "mine",
        quantity = width === 1360 ? "mine" : "sample";
      await click(".completion-mark[data-id=" + check + "]");
      await step(3, "confirm");
      await click("#activity-form [type=submit]");
      await step(4);
      await click(".completion-mark[data-id=" + quantity + "]");
      await step(4, "amount");
      if (width === 1360) {
        await p.fill("[name=quantity]", "10");
        await click("#activity-form [type=submit]");
        await p.locator("#activity-form").waitFor({ state: "hidden" });
        await step(4, "partial");
        await click(".completion-mark[data-id=" + quantity + "]");
        assert.equal(await p.inputValue("[name=quantity]"), "15");
      }
      await click("#activity-form [type=submit]");
      await step(5);
      await click(".lesson-award button");
      await step(6);
      await click(".hero .progress");
      await step(7);
      await click("[data-habit-stat-id=" + quantity + "] button");
      await step(8);
      await click("nav [data-companion]");
      await step(9);
      await click("#feed-pet");
      await p.waitForSelector(".lesson-end");
      assert.equal(a.foodBalance, 0);
      assert.equal(cloud.calls.length, before);
      assert.equal(pets.calls.filter((c) => c.name === "feed_pet").length, 0);
      await click(".lesson-end .primary");
      await p.waitForSelector("#habit-form");
      assert.equal(await p.inputValue("[name=name]"), "走一小段路");
      assert.equal(
        await p
          .locator('[data-weekday="' + current + '"]')
          .getAttribute("aria-pressed"),
        "false",
      );
      await click("#habit-form [type=submit]");
      await p.waitForSelector(".new-habit");
      await click("[data-view=settings]");
      p.once("dialog", (d) => d.dismiss());
      await click("[data-action=pause]");
      assert.equal(cloud.inactive.size, 0);
      p.once("dialog", (d) => d.accept());
      await click("[data-action=pause]");
      await p.waitForSelector("[data-action=resume]");
      assert.equal(cloud.inactive.size, 1);
      await click("[data-action=resume]");
      await p.waitForSelector("[data-action=pause]");
      assert.equal(cloud.inactive.size, 0);
      await p.reload();
      await p.waitForSelector(".tour-help");
      await p.waitForSelector(".new-habit");
      await shot("home");
      await click(".tour-help");
      await step(1, "replay");
      await click(".new-habit");
      await click(".skipfixed");
      await p.waitForSelector(".new-habit");
      assert.equal(await p.locator(".coach").count(), 0);
      assert.equal(a.pets.length, 1);
      assert.deepEqual(errors, []);
      console.log(width, "passed");
    } catch (e) {
      await p.screenshot({ path: out + "/" + width + "-failed.png" });
      console.log((await p.locator("body").innerText()).slice(-400));
      throw e;
    } finally {
      await ctx.close();
    }
  }
} finally {
  await browser?.close();
  server?.kill();
}
