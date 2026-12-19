const assert = require("node:assert/strict");
const { mkdirSync, readFileSync } = require("node:fs");
const { resolve } = require("node:path");
const { chromium } = require(process.env.DAILYPEAK_PLAYWRIGHT || "playwright");

const port = Number(process.argv[2] || 3000);
const output = resolve(process.argv[3] || __dirname);
const treatments = {
  soft: "Soft Atmospheric",
  sculpted: "Sculpted Alpine",
  monumental: "Monumental Minimalism",
};
const stages = { base: "Base Camp", ridge: "Ridge", summit: "Summit", full: "Full Mountain" };
const viewports = { desktop: { width: 1440, height: 900 }, mobile: { width: 390, height: 844 } };

async function open(page, title) {
  const summary = page.locator("summary").filter({ has: page.getByText(title, { exact: true }) });
  if (!await summary.evaluate((node) => node.parentElement.open)) await summary.click();
}

async function capture(page, name) {
  await page.getByRole("button", { name: "Hide controls", exact: true }).click();
  await page.screenshot({
    path: resolve(output, name + ".png"), scale: "css",
    style: ".preview-button { visibility: hidden !important; }",
  });
  await page.getByRole("button", { name: "Show controls", exact: true }).click();
}

async function review(browser, device, viewport) {
  const page = await browser.newPage({
    viewport, isMobile: device === "mobile", hasTouch: device === "mobile", reducedMotion: "reduce",
  });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`http://localhost:${port}`);
  await page.waitForFunction(() => document.querySelector(".landscape")?.dataset.cameraRenderer === "canvas");
  for (const section of ["Main Mountain", "Lighting timeline", "Weather"]) await open(page, section);
  const choose = (id, value) => page.locator("#" + id).selectOption(value);
  const fill = (id, value) => page.locator("#" + id).fill(String(value));
  const outline = page.locator("[data-mountain-outline]");
  const camera = page.locator("[data-mountain-camera]");
  const color = page.locator('stop[data-mountain-paint="alpine-rock"]');
  const paths = new Set();
  const cameraByStage = new Map();
  await choose("journey", "fullDay");
  await fill("weather-duration", 0);
  await fill("mountain-seed", "ridge-4192");
  await choose("weather-preset", "partly");
  for (const treatment of [...Object.keys(treatments), "original"]) {
    await fill("time-of-day", 845);
    await choose("mountain-treatment", treatment);
    const path = await outline.getAttribute("d");
    paths.add(path);
    for (const stage of Object.keys(stages)) {
      await choose("mountain-framing", stage);
      assert.equal(await outline.getAttribute("d"), path);
      if (treatment !== "original") {
        const transform = await camera.getAttribute("transform");
        if (cameraByStage.has(stage)) assert.equal(transform, cameraByStage.get(stage));
        else cameraByStage.set(stage, transform);
      }
      await capture(page, `${device}-${treatment}-${stage}`);
    }
    await choose("mountain-framing", "summit");
    const daylight = treatment === "original" ? undefined : await color.getAttribute("stop-color");
    await fill("time-of-day", 1340);
    if (daylight) assert.notEqual(await color.getAttribute("stop-color"), daylight);
    assert.equal(await outline.getAttribute("d"), path);
    await capture(page, `${device}-${treatment}-moonlight`);
  }
  assert.equal(paths.size, 4);
  await choose("mountain-archetype", "emerald");
  assert.equal(await page.locator("#mountain-treatment").count(), 0);
  await choose("mountain-archetype", "twin");
  assert.equal(await page.locator("#mountain-treatment").count(), 0);
  await choose("mountain-archetype", "alpine");
  assert.equal(await page.locator("#mountain-treatment").inputValue(), "original");

  if (device === "desktop") {
    await choose("mountain-treatment", "soft");
    await fill("mountain-snow", 0);
    assert.equal(await page.locator('stop[data-mountain-paint="alpine-snow"]').count(), 0);
    await fill("mountain-snow", 65);
    await fill("time-of-day", 845);
    await choose("mountain-framing", "full");
    await choose("weather-preset", "overcast");
    await open(page, "Diagnostics & test effects");
    await page.getByRole("button", { name: "Trigger cloud formation", exact: true }).click();
    await page.waitForFunction(() => {
      const cloud = document.querySelector("[data-mountain-front-clouds] [data-cloud]");
      const mountain = document.querySelector("[data-mountain-outline]");
      if (!cloud || !mountain || Number(cloud.getAttribute("opacity")) < .17) return false;
      const cloudBox = cloud.getBoundingClientRect();
      const mountainBox = mountain.getBoundingClientRect();
      return cloudBox.right > mountainBox.left + mountainBox.width * .38 &&
        cloudBox.left < mountainBox.right - mountainBox.width * .38 &&
        cloudBox.bottom > mountainBox.top && cloudBox.top < mountainBox.bottom;
    });
    await capture(page, "desktop-soft-cloud");
  }
  assert.deepEqual(errors, []);
  await page.close();
}

async function sheet(browser, name, title, subtitle, columns, rows, imageWidth) {
  const width = columns.length * (imageWidth + 18) + 54;
  const page = await browser.newPage({ viewport: { width, height: 760 } });
  const cells = rows.map(([label, files]) => `<h2>${label}</h2><section>${files.map((file) => {
    const source = readFileSync(resolve(output, file + ".png")).toString("base64");
    return `<img src="data:image/png;base64,${source}" width="${imageWidth}" alt="">`;
  }).join("")}</section>`).join("");
  await page.setContent(`<!doctype html><meta charset="utf-8"><style>
    body {margin: 0; padding: 28px 36px 36px; background: #21313a; color: #f5efe1; font: 16px Arial, sans-serif}
    h1,h2 {font-family: Georgia, serif; font-weight: normal; margin: 0}
    h1 {font-size: 39px} h2 {font-size: 22px; margin: 20px 0 8px}
    p {color: #c4d2d0; margin: 9px 0 24px}
    section,header {display: grid; grid-template-columns: repeat(${columns.length}, ${imageWidth}px); gap: 18px}
    header {font-size: 17px} img {border-radius: 5px; display: block}
  </style><h1>${title}</h1><p>${subtitle}</p><header>${columns.map((name) => `<span>${name}</span>`).join("")}</header>${cells}`);
  await page.screenshot({ path: resolve(output, name + ".png"), fullPage: true });
  await page.close();
}

async function run() {
  mkdirSync(output, { recursive: true });
  const browser = await chromium.launch({
    executablePath: process.env.DAILYPEAK_CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe",
    args: ["--no-sandbox"],
  });
  try {
    for (const [device, viewport] of Object.entries(viewports)) await review(browser, device, viewport);
    for (const [device, width] of [["desktop", 450], ["mobile", 270]]) {
      await sheet(browser, `alpine-treatments-${device}`, "Alpine Peak · Three treatments",
        `Seed ridge-4192 · 14:05 · Partly cloudy · ${device === "desktop" ? "Desktop" : "Portrait mobile"}`,
        Object.values(treatments), Object.entries(stages).map(([stage, title]) =>
          [title, Object.keys(treatments).map((treatment) => `${device}-${treatment}-${stage}`)]), width);
    }
    await sheet(browser, "alpine-lighting", "Alpine Peak · Daylight and moonlight", "Summit · Seed ridge-4192 · Portrait mobile",
      Object.values(treatments), [["Daylight", "summit"], ["Moonlight", "moonlight"]].map(([label, stage]) =>
        [label, Object.keys(treatments).map((treatment) => `mobile-${treatment}-${stage}`)]), 270);
    await sheet(browser, "alpine-before-after", "Alpine Peak · Before and after", "Seed ridge-4192 · 14:05 · Partly cloudy · Desktop",
      ["Task 003D", "Soft Atmospheric", "Sculpted Alpine", "Monumental Minimalism"],
      Object.entries(stages).map(([stage, title]) =>
        [title, ["original", ...Object.keys(treatments)].map((treatment) => `desktop-${treatment}-${stage}`)]), 345);
  } finally {
    await browser.close();
  }
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
