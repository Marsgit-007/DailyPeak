const assert = require("node:assert/strict");
const { chromium } = require(process.env.DAILYPEAK_PLAYWRIGHT || "playwright");
const { resolve } = require("node:path");

const port = Number(process.argv[2]) || 3000;
const out = process.argv[3] || __dirname;
const cleanStyle = ".preview-button { opacity: 0 !important; }";
const cases = {
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
  mobile: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
};
const frames = ["base", "ridge", "summit", "full"];
const open = async (p, exactTitle) => {
  const summary = p.locator("summary").filter({ has: p.getByText(exactTitle, { exact: true }) });
  if (!await summary.evaluate((node) => node.parentElement.open)) await summary.click();
};
const button = (p, name) => p.getByRole("button", { name, exact: true });
const spec = (p, id) => p.locator("#mountain-" + id);
const outline = (p) => p.locator("[data-mountain-outline]").getAttribute("d");
const camera = (p) => p.locator("[data-mountain-camera]").getAttribute("transform");

async function screenshot(p, filename) {
  await button(p, "Hide controls").click();
  await p.screenshot({ path: resolve(out, filename + ".png"), scale: "css", style: cleanStyle });
  await button(p, "Show controls").click();
}

async function verifyProjection(p, framing) {
  const data = await p.evaluate(() => {
    const path = document.querySelector("[data-mountain-outline]");
    const refined = Boolean(document.querySelector('stop[data-mountain-paint="alpine-rock"]'));
    const box = path.getBBox();
    const matrix = path.getScreenCTM();
    const summit = path.getTotalLength();
    let top = new DOMPoint(Infinity, Infinity);
    for (let index = 0; index <= 3200; index++) {
      const point = path.getPointAtLength(index * summit / 3200);
      if (point.y < top.y) top = point;
    }
    const peak = top.matrixTransform(matrix);
    const left = new DOMPoint(box.x, box.y).matrixTransform(matrix);
    const right = new DOMPoint(box.x + box.width, box.y + box.height).matrixTransform(matrix);
    return { peak: [peak.x, peak.y], left: [left.x, left.y], right: [right.x, right.y],
      width: innerWidth, height: innerHeight, scale: [matrix.a, matrix.d], refined };
  });
  assert.ok(Math.abs(data.scale[0] / data.scale[1] - 1) < .005, "perspective distorts geometry");
  if (framing === "base" || framing === "ridge") assert.ok(data.peak[1] < 0, "early view reveals summit");
  if (framing === "summit" || framing === "full") {
    assert.ok(data.peak[1] > data.height * .1 && data.peak[1] < data.height * .63);
    assert.ok(data.peak[0] > 0 && data.peak[0] < data.width);
  }
  if (framing === "full" && (!data.refined || data.width >= data.height)) {
    assert.ok(data.left[0] > 12 && data.right[0] < data.width - 12 && data.right[1] < data.height - 12);
  }
}

async function verifyMotion(p) {
  await p.emulateMedia({ reducedMotion: "no-preference" });
  await open(p, "Diagnostics & test effects");
  await button(p, "Trigger cloud formation").click();
  const cloud = p.locator("[data-mountain-front-clouds] [data-cloud]").first();
  await p.waitForFunction(() => Number(document.querySelector("[data-mountain-front-clouds] [data-cloud]").getAttribute("opacity")) > .1);
  const start = await cloud.getAttribute("transform");
  await button(p, "Hide controls").click();
  await p.waitForFunction((value) => document.querySelector("[data-mountain-front-clouds] [data-cloud]").getAttribute("transform") !== value, start);
  await p.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, value: true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  const pausedCloud = await cloud.getAttribute("transform");
  await p.waitForTimeout(180);
  assert.equal(await cloud.getAttribute("transform"), pausedCloud);
  await p.evaluate(() => {
    delete document.hidden;
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await p.waitForFunction((value) => document.querySelector("[data-mountain-front-clouds] [data-cloud]").getAttribute("transform") !== value, pausedCloud);
  await button(p, "Show controls").click();
  await button(p, "Trigger rainfall").click();
  await p.waitForFunction(() => [...document.querySelectorAll("[data-particle-plane]")].some((c) => Number(c.dataset.particleCount) > 0));
  await spec(p, "framing").selectOption("base");
  const pine = p.locator("[data-main-mountain] [data-tree-stand] path").first();
  const resting = await pine.evaluate((node) => getComputedStyle(node).transform);
  await button(p, "Trigger wind gust").click();
  await p.waitForFunction((value) => {
    const node = document.querySelector("[data-main-mountain] [data-tree-stand] path");
    return node && getComputedStyle(node).transform !== value;
  }, resting);
  await spec(p, "framing").selectOption("ridge");
  await button(p, "Trigger bird flock").click();
  await p.waitForFunction(() => [...document.querySelectorAll("[data-wildlife]")].some((bird) => Number(bird.getAttribute("opacity")) > 0.05));
  await open(p, "Spatial fog");
  await button(p, "Force Fog Bank").click();
  const fog = p.locator("[data-weather-diagnostics] dt").filter({ hasText: "Near-camera opacity" })
    .locator("xpath=following-sibling::dd[1]");
  await p.waitForFunction(() => {
    const dt = [...document.querySelectorAll("[data-weather-diagnostics] dt")].find((el) => el.textContent === "Near-camera opacity");
    return parseFloat(dt.nextElementSibling.textContent) >= 40;
  }, null, { timeout: 10000 });
  assert.ok(await fog.isVisible());
  assert.ok(await p.evaluate(() => {
    const svg = document.querySelector("svg.landscape");
    const mountain = svg.querySelector("[data-main-mountain]");
    const mask = Node.DOCUMENT_POSITION_FOLLOWING;
    return (mountain.compareDocumentPosition(svg.querySelector("[data-mountain-front-clouds]")) & mask) &&
      (mountain.compareDocumentPosition(svg.querySelector("[data-fog-layer='near']")) & mask) &&
      (svg.compareDocumentPosition(document.querySelector(".near-fog-buffer")) & mask) &&
      getComputedStyle(document.querySelector(".near-fog-buffer")).pointerEvents === "none";
  }));
  await screenshot(p, "desktop-near-camera-fog");
}

async function run() {
  const browser = await chromium.launch({
    executablePath: process.env.DAILYPEAK_CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe",
    args: ["--no-sandbox"],
  });
  try {
    let desktopPath;
    for (const [device, options] of Object.entries(cases)) {
      const p = await browser.newPage({ ...options, reducedMotion: "reduce" });
      const errors = [];
      p.on("pageerror", (error) => errors.push(error.message));
      await p.goto(`http://localhost:${port}`);
      await p.waitForFunction(() => document.querySelector(".landscape")?.dataset.cameraRenderer === "canvas");
      await open(p, "Main Mountain");
      await open(p, "Lighting timeline");
      await open(p, "Weather");
      await p.locator("#journey").selectOption("fullDay");
      await p.locator("#weather-duration").fill("0");
      await p.locator("#weather-preset").selectOption("partly");
      const hour = p.locator("#time-of-day");
      await hour.fill("845");
      const seed = await spec(p, "seed").inputValue();
      const original = await outline(p);
      if (device === "desktop") desktopPath = original;
      else assert.equal(original, desktopPath, "viewport changes world coordinates");
      for (const framing of frames) {
        await spec(p, "framing").selectOption(framing);
        await verifyProjection(p, framing);
        assert.equal(await outline(p), original);
        await screenshot(p, `${device}-${framing}`);
      }

      const frame = await camera(p);
      await spec(p, "horizontal").fill("12");
      await spec(p, "vertical").fill("-8");
      await spec(p, "zoom").fill("105");
      assert.notEqual(await camera(p), frame);
      assert.equal(await outline(p), original);
      await spec(p, "framing").selectOption("base");
      await spec(p, "framing").selectOption("full");
      assert.equal(await camera(p), frame);

      await p.getByRole("switch", { name: "Show route anchors" }).check();
      await p.getByRole("switch", { name: "Show elevation zones" }).check();
      await p.getByRole("switch", { name: "Show mountain bounds" }).check();
      await p.getByRole("switch", { name: "Show gameplay safe areas" }).check();
      assert.equal(await p.locator("[data-route-anchor] circle").count(), 3);
      assert.equal(await p.locator("[data-gameplay-safe-area]").count(), 1);
      if (device === "desktop") {
        await p.getByRole("switch", { name: "Show gameplay safe areas" }).uncheck();
        await p.screenshot({ path: resolve(out, "desktop-route-guides.png"), scale: "css",
          style: ".inspector, .masthead, .scene-caption, .scene-meta, .preview-button { visibility: hidden !important; }" });
      }
      await button(p, "Hide controls").click();
      assert.equal(await p.locator("[data-mountain-guides]").count(), 0);
      assert.equal(await p.locator("[data-gameplay-safe-area]").count(), 0);
      await button(p, "Show controls").click();

      const surfaceSample = () => p.locator('stop[data-mountain-paint="alpine-rock"]').getAttribute("stop-color");
      const daylight = await surfaceSample();
      await hour.fill("1340");
      assert.notEqual(await surfaceSample(), daylight);
      assert.equal(await outline(p), original);
      const ambientTime = await hour.inputValue();
      const ambientPreset = await p.locator("#weather-preset").inputValue();
      await button(p, "Regenerate mountain").click();
      assert.notEqual(await outline(p), original);
      assert.equal(await hour.inputValue(), ambientTime);
      assert.equal(await p.locator("#weather-preset").inputValue(), ambientPreset);
      await spec(p, "seed").fill(seed);
      assert.equal(await outline(p), original);
      await spec(p, "visible").uncheck();
      assert.equal(await p.locator("[data-main-mountain]").count(), 0);
      await spec(p, "visible").check();
      assert.equal(await outline(p), original);

      if (device === "desktop") {
        await hour.fill("845");
        for (const archetype of ["emerald", "twin"]) {
          await spec(p, "archetype").selectOption(archetype);
          assert.notEqual(await outline(p), original);
          await verifyProjection(p, "full");
          await screenshot(p, `desktop-${archetype}-full`);
        }
        await spec(p, "archetype").selectOption("alpine");
        await hour.fill("1120");
        await screenshot(p, "desktop-golden-full");
        await spec(p, "framing").selectOption("ridge");
        await hour.fill("940");
        await p.locator("#weather-preset").selectOption("heavyRain");
        await screenshot(p, "desktop-rain-ridge");
        await verifyMotion(p);
      } else {
        await spec(p, "framing").selectOption("summit");
        await p.locator("#weather-preset").selectOption("clear");
        await hour.fill("1340");
        await screenshot(p, "mobile-moonlight-summit");
        const still = await p.locator("[data-sun]").evaluate((e) => e.style.transform);
        await p.waitForTimeout(300);
        assert.equal(await p.locator("[data-sun]").evaluate((e) => e.style.transform), still);
        await p.locator("#weather-preset").selectOption("heavySnow");
        await hour.fill("480");
        await screenshot(p, "mobile-snow-summit");
        for (const viewport of [{ width: 320, height: 640 }, { width: 844, height: 390 }]) {
          await p.setViewportSize(viewport);
          await spec(p, "framing").selectOption("full");
          await p.waitForFunction((width) => document.querySelector(".landscape").clientWidth === width, viewport.width);
          await verifyProjection(p, "full");
          assert.equal(await outline(p), original);
          await spec(p, "framing").selectOption("base");
          await verifyProjection(p, "base");
        }
      }
      assert.deepEqual(errors, []);
      await p.close();
      console.log(device, "mountain, camera, guide, lighting and preview checks passed");
    }
  } finally {
    await browser.close();
  }
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
