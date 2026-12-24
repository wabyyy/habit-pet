import assert from "node:assert/strict";
import { readFile, mkdir } from "node:fs/promises";
import { resolve, extname } from "node:path";
import { chromium } from "playwright";
import { mockAuth, fixtureUsers } from "./auth-fixture.mjs";

// Exercise the published build with synthetic HTTP responses and no live API.
const origin = "https://welcome.example.test";
const dist = resolve("dist");
const types = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".ttf": "font/ttf",
};
const artifacts = process.env.QA_ARTIFACT_DIR;
if (artifacts) await mkdir(artifacts, { recursive: true });
const browser = await chromium.launch({
  executablePath:
    process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || "/usr/bin/chromium",
});
try {
  for (const reducedMotion of ["no-preference", "reduce"]) {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      locale: "zh-TW",
      reducedMotion,
    });
    await context.route("**/*", async (route) => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) return route.abort();
      if (url.pathname === "/index.html")
        return route.fulfill({ contentType: "text/html", body: "Signed in" });
      const file = resolve(dist, `.${url.pathname}`);
      if (!file.startsWith(`${dist}/`)) return route.abort();
      return route.fulfill({
        body: await readFile(file),
        contentType: types[extname(file)] || "application/octet-stream",
      });
    });
    const auth = await mockAuth(context);
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(`${origin}/auth-preview.html#login`);
    await page.getByRole("heading", { name: "歡迎回家" }).waitFor();
    await page.evaluate(() => document.fonts.ready);

    // Verify the build still loads the two original in-app sprite sheets.
    for (const species of ["cat", "dog"]) {
      const image = page.locator(`#porch-${species}-art`);
      const src = await image.getAttribute("href");
      assert.ok(src.endsWith(`/assets/companions/${species}-poses.png`));
      assert.equal(
        await page.evaluate(async (src) => {
          const image = new Image();
          image.src = src;
          await image.decode();
          return image.naturalWidth > 0;
        }, src),
        true,
      );
    }
    if (reducedMotion === "no-preference") {
      for (const width of [320, 390, 768, 1440]) {
        await page.setViewportSize({ width, height: width < 500 ? 844 : 900 });
        await page.locator(".legal-links").scrollIntoViewIfNeeded();
        assert.ok(
          await page.evaluate(() => document.body.scrollWidth <= innerWidth),
          `login must fit at ${width}px`,
        );
        assert.equal(await page.locator(".login-button").isVisible(), true);
        if (artifacts)
          await page.screenshot({
            path: `${artifacts}/welcome-${width}.png`,
            fullPage: true,
          });
      }
      await page.locator("[data-motion-toggle]").click();
      assert.equal(
        await page
          .locator(".porch-dog .porch-breath")
          .evaluate((el) => getComputedStyle(el).animationPlayState),
        "paused",
      );
      await page.locator("[data-motion-toggle]").click();
    } else {
      assert.equal(
        await page
          .locator(".porch-dog .porch-breath")
          .evaluate((el) => getComputedStyle(el).animationName),
        "none",
      );
    }
    await page.locator("#login-email").fill(fixtureUsers[0].email);
    await page.locator("#login-password").fill("fixture-password");
    await page.locator("[data-password-toggle]").click();
    assert.equal(
      await page.locator("#login-password").getAttribute("type"),
      "text",
    );
    await page.locator("[data-password-toggle]").click();
    auth.rejectLogin = true;
    await page.locator(".login-button").click();
    await page.getByText("登入失敗", { exact: false }).waitFor();
    assert.equal(await page.locator(".greeting").count(), 0);
    assert.equal(await page.locator(".login-button").isEnabled(), true);

    auth.rejectLogin = false;
    await page.locator(".login-button").click();
    if (reducedMotion === "no-preference") {
      await page.locator(".greeting").waitFor();
      assert.equal(await page.locator(".login-button").isDisabled(), true);
      assert.equal(
        await page
          .locator(".porch-smile")
          .first()
          .evaluate((el) => getComputedStyle(el).opacity),
        "1",
      );
      const before = auth.requested.length;
      await page
        .locator("#login-form")
        .evaluate((form) => form.requestSubmit());
      assert.equal(
        auth.requested.length,
        before,
        "ignore resubmits during greeting",
      );
    }
    await page.waitForURL(`${origin}/index.html`);
    assert.equal(
      auth.requested.filter((r) => r.path.endsWith("/token")).length,
      2,
    );
    assert.deepEqual(errors, []);
    await context.close();
    console.log(`PASS welcome login, ${reducedMotion}`);
  }
} finally {
  await browser.close();
}
