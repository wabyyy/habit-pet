import assert from "node:assert/strict";
import { readFile, mkdir } from "node:fs/promises";
import { resolve, extname } from "node:path";
import { chromium } from "playwright";

const origin = "https://rewards.example.test";
const browser = await chromium.launch({
  executablePath:
    process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || "/usr/bin/chromium",
});
const out = process.env.QA_ARTIFACT_DIR;
if (out) await mkdir(out, { recursive: true });
try {
  const page = await browser.newPage({ reducedMotion: "reduce" });
  const types = {
    ".js": "text/javascript",
    ".png": "image/png",
    ".css": "text/css",
    ".ttf": "font/ttf",
  };
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === "/")
      return route.fulfill({
        contentType: "text/html",
        body: '<!doctype html><html lang="zh-Hant"><link rel="stylesheet" href="styles.css"><link rel="stylesheet" href="styles/habit-reward.css"><body></body>',
      });
    const file = resolve("dist", "." + url.pathname);
    if (!file.startsWith(resolve("dist") + "/")) return route.abort();
    return route.fulfill({
      contentType: types[extname(file)],
      body: await readFile(file),
    });
  });
  await page.goto(origin);
  await page.evaluate(async () => {
    const { createHabitRewardDialog } =
      await import("/components/habit-reward-dialog.js");
    window.reward = createHabitRewardDialog();
  });
  const dialog = page.locator("dialog");
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: width === 320 ? 568 : 844 });
    for (const typeCode of ["cat", "dog"])
      for (const stage of ["baby", "young", "adult"]) {
        const name =
          width === 320
            ? "<小夥伴>".repeat(4)
            : typeCode === "cat"
              ? "麻糬"
              : "布丁";
        const pet = { typeCode, stage, name };
        const habitName =
          width === 320 ? "<b>每日閱讀</b>".repeat(4) : "念日文";
        await page.evaluate(
          async ({ pet, habitName }) => {
            window.result = window.reward.show({ pet, amount: 13, habitName });
            await document.querySelector(".reward-art").decode();
            await document.fonts.ready;
          },
          { pet, habitName },
        );
        assert.equal(
          await dialog.locator(".reward-art").getAttribute("src"),
          "./assets/companions/" + typeCode + "-reward-" + stage + ".png",
        );
        assert.equal(
          await dialog.locator(".reward-pet-link span").textContent(),
          "去看" + name,
        );
        assert.ok(
          (await dialog.locator("h2").textContent()).includes(habitName),
        );
        assert.match(await dialog.locator("strong").textContent(), /^\+13$/);
        assert.ok(
          await dialog.evaluate(
            (d) =>
              d.scrollWidth <= d.clientWidth &&
              d.getBoundingClientRect().bottom <= innerHeight + 1,
          ),
        );
        if (out && width === 390)
          await dialog.screenshot({
            path: out + "/" + typeCode + "-" + stage + ".png",
          });
        await dialog.getByRole("button", { name: "收下" }).click();
        assert.equal(await page.evaluate(() => window.result), true);
      }
  }
  console.log(
    "PASS 6 reward illustrations at 320, 390 and 1280px, escaped names and close behavior",
  );
} finally {
  await browser.close();
}
