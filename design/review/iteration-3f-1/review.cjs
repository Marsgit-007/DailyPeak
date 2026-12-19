const assert = require("node:assert/strict");
const { mkdirSync, readFileSync, writeFileSync } = require("node:fs");
const { resolve } = require("node:path");
const { chromium } = require(process.env.DAILYPEAK_PLAYWRIGHT || "playwright");
const { captureMP4, setup, open, press, select, fill, outline, waitPosition, views } = require("../iteration-3e/review.cjs");
const { profile } = require("../iteration-3f/review.cjs");

const [command = "verify"] = process.argv.slice(2);
const output = resolve(process.env.DAILYPEAK_GROUND_REVIEW || __dirname);
const scratch = resolve(process.env.DAILYPEAK_GROUND_SCRATCH || ".next/ground-review");
const cleanStyle = ".preview-button, .reveal-skip { visibility: hidden !important; }";
const effects = ["Clouds", "Fog and mist", "Rain", "Snow"];
const toggle = (page, name) => page.getByRole("switch", { name, exact: true });
const archetypes = { alpine: "Alpine Peak", emerald: "Emerald Giant", twin: "Twin Peaks" };
const compositions = { clear: "Grounded Alpine Mountain", valley: "Atmospheric Valley Mountain", clouds: "Above the Clouds" };

async function clearWeather(page) {
  await select(page, "weather-preset", "clear");
  for (const section of ["Effect visibility & quality", "Spatial fog"]) await open(page, section);
  for (const name of [...effects, "Near-camera fog", "Completed route", "Results safe-area preview"]) {
    const control = toggle(page, name);
    if (await control.isChecked()) await control.uncheck();
    assert.equal(await control.isChecked(), false, name);
  }
  for (const id of ["camera-fog-distant", "camera-fog-foreground", "camera-fog-near"]) await fill(page, id, 0);
}

async function studio(browser, device) {
  const ctx = await setup(browser, device);
  await open(ctx.page, "Summit Reveal");
  await open(ctx.page, "Main Mountain");
  return ctx;
}

async function screenshot(page, stem, folder = output) {
  await press(page, "Hide controls");
  await page.screenshot({ path: resolve(folder, stem + ".png"), style: cleanStyle });
  await press(page, "Show controls");
}

async function comparison(browser, label) {
  for (const device of Object.keys(views)) {
    const { page } = await studio(browser, device);
    try {
      await clearWeather(page);
      await press(page, "Base Camp view");
      await screenshot(page, `${label}-${device}-base`);
      await press(page, "Skip to final composition");
      await waitPosition(page, 3);
      await screenshot(page, `${label}-${device}-clear`);
    } finally {
      await page.close();
    }
  }
}

async function environment(page, id) {
  if (id === "clear") return clearWeather(page);
  const preset = id === "clouds" ? "storm" : id === "valley" ? "emerald" : id;
  await select(page, "reveal-preset", preset);
  await open(page, "Spatial fog");
  await fill(page, "camera-fog-distant", 68);
  if (id === "valley") {
    await select(page, "weather-preset", "fog");
    await fill(page, "time-of-day", 568);
  }
}

async function assertGroundCoverage(page) {
  const coverage = await page.locator("[data-ground-outline]").evaluate((path) => {
    const inverse = path.getScreenCTM().inverse();
    return [.07, .27, .51, .76, .93].map((x) =>
      path.isPointInFill(new DOMPoint(innerWidth * x, innerHeight * .985).matrixTransform(inverse)));
  });
  assert.ok(coverage.every(Boolean), `continuous terrain does not reach the bottom across the viewport: ${coverage}`);
}

async function verify(browser) {
  for (const device of Object.keys(views)) {
    const { page } = await studio(browser, device);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    try {
      await clearWeather(page);
      for (const id of Object.keys(archetypes)) {
        await select(page, "mountain-archetype", id);
        for (const seed of ["ridge-4192", "glacier-17", "fern-83"]) {
          await fill(page, "mountain-seed", seed);
          await press(page, "Base Camp view");
          const shape = await outline(page);
          const ground = await page.locator("[data-ground-outline]").getAttribute("d");
          await assertGroundCoverage(page);
          for (const stage of ["Ridge view", "Summit view", "Skip to final composition"]) {
            await press(page, stage);
            assert.equal(await outline(page), shape);
            assert.equal(await page.locator("[data-ground-outline]").getAttribute("d"), ground);
          }
          await assertGroundCoverage(page);
          const scale = await page.locator("[data-ground-outline]").evaluate((path) => {
            const matrix = path.getScreenCTM();
            return [matrix.a, matrix.d];
          });
          assert.ok(Math.abs(scale[0] - scale[1]) < .005);
          assert.equal(await page.locator("[data-reveal-foothill]").count(), 0);
          assert.equal(await page.locator(".landscape").getAttribute("data-ascent-cloud"), "0.000");
        }
      }
      if (device === "portrait") {
        await select(page, "mountain-archetype", "alpine");
        await fill(page, "mountain-seed", "ridge-4192");
        const ground = await page.locator("[data-ground-outline]").getAttribute("d");
        for (const lighting of ["golden", "emerald", "lavender", "midnight", "valley", "clouds"]) {
          await environment(page, lighting);
          await press(page, "Skip to final composition");
          assert.equal(await page.locator("[data-ground-outline]").getAttribute("d"), ground);
          await assertGroundCoverage(page);
        }
        await select(page, "ascent-duration", 800);
        await select(page, "reveal-duration", 2500);
        await press(page, "Preview complete ascent and reveal");
        await press(page, "Hide controls");
        for (const step of [.35, 1.3, 2.16, 2.7]) {
          await page.waitForFunction((step) => Number(document.querySelector(".landscape").dataset.ascentPosition) > step, step);
          assert.equal(await page.locator("[data-ground-outline]").getAttribute("d"), ground);
        }
        await waitPosition(page, 3);
        await page.setViewportSize({ width: 844, height: 390 });
        await page.waitForFunction(() => {
          const svg = document.querySelector(".landscape");
          const matrix = svg.querySelector("[data-ground-outline]")?.getScreenCTM();
          return svg.clientWidth === 844 && matrix && Math.abs(matrix.a - matrix.d) < .005;
        });
        assert.equal(await page.locator("[data-ground-outline]").getAttribute("d"), ground);
        await assertGroundCoverage(page);
        await press(page, "Show controls");
        await clearWeather(page);
        await toggle(page, "Reduced-motion reveal preview").check();
        await press(page, "Preview successful reveal");
        await waitPosition(page, 3);
        await assertGroundCoverage(page);
      }
      assert.deepEqual(errors, []);
    } finally {
      await page.close();
    }
  }
  console.log("Verified opaque ground with weather effects off across nine seeded archetype combinations on both viewports, all stages, lighting and weather continuity, orientation and reduced motion.");
}

async function sheet(browser, { name, title, subtitle, columns, width, cards }) {
  const page = await browser.newPage({ viewport: { width: columns * (width + 18) + 54, height: 390 } });
  try {
    const figures = cards.map(([file, label]) => {
      const data = readFileSync(file).toString("base64");
      return `<figure><img src="data:image/png;base64,${data}" width="${width}" alt=""><figcaption>${label}</figcaption></figure>`;
    }).join("");
    await page.setContent(`<!doctype html><meta charset="utf-8"><style>
      body{margin:0;padding:28px 36px 36px;background:#203039;color:#f4edde;font:16px Arial,sans-serif}
      h1{font:36px Georgia,serif;margin:0 0 8px}p{color:#ccd5d2;margin:0 0 24px}
      section{display:grid;grid-template-columns:repeat(${columns},${width}px);gap:18px}
      figure{margin:0}img{display:block;border-radius:6px}figcaption{margin:10px 0 2px}
    </style><h1>${title}</h1><p>${subtitle}</p><section>${figures}</section>`);
    await page.screenshot({ path: resolve(output, name + ".png"), fullPage: true });
  } finally {
    await page.close();
  }
}

async function gallery(browser) {
  await comparison(browser, "after");
  const folder = resolve(scratch, "stills");
  mkdirSync(folder, { recursive: true });
  for (const device of Object.keys(views)) {
    const { page } = await studio(browser, device);
    try {
      for (const id of Object.keys(compositions)) {
        await environment(page, id);
        await press(page, "Skip to final composition");
        await screenshot(page, `${device}-${id}`, folder);
      }
      if (device === "portrait") {
        for (const id of ["golden", "emerald", "lavender", "midnight"]) {
          await environment(page, id);
          await press(page, "Skip to final composition");
          await screenshot(page, `light-${id}`, folder);
        }
      }
      await environment(page, "golden");
      await toggle(page, "Results safe-area preview").check();
      await press(page, "Skip to final composition");
      await screenshot(page, `results-${device}`);
      await environment(page, "emerald");
      await fill(page, "time-of-day", 830);
      await clearWeather(page);
      for (const id of Object.keys(archetypes)) {
        await select(page, "mountain-archetype", id);
        await press(page, "Skip to final composition");
        await screenshot(page, `${device}-${id}`, folder);
      }
    } finally {
      await page.close();
    }
    const width = device === "desktop" ? 440 : 265;
    await sheet(browser, {
      name: `compositions-${device}`, title: "One mountain, three atmospheres", columns: 3, width,
      subtitle: "Monumental Minimalism · Alpine Peak · ridge-4192",
      cards: Object.entries(compositions).map(([id, name]) => [resolve(folder, `${device}-${id}.png`), name]),
    });
    await sheet(browser, {
      name: `archetypes-${device}`, title: "Grounding across the archetypes", columns: 3, width,
      subtitle: "Seed ridge-4192 · Clear daylight · Cloud, fog and precipitation effects off",
      cards: Object.entries(archetypes).map(([id, name]) => [resolve(folder, `${device}-${id}.png`), name]),
    });
    await sheet(browser, {
      name: `before-after-${device}`, title: "The mountain and its foothills", columns: 2, width: device === "desktop" ? 690 : 330,
      subtitle: "Same seed and daylight · Clouds, fog, rain and snow off",
      cards: [["clear", "Final reveal"], ["base", "Base Camp"]].flatMap(([stage, name]) =>
        ["before", "after"].map((version) => [resolve(output, `${version}-${device}-${stage}.png`),
          `${name} · ${version === "before" ? "Task 003F" : "Connected terrain"}`])),
    });
  }
  await sheet(browser, {
    name: "lighting-portrait", title: "Alpine Peak through the day", columns: 4, width: 231,
    subtitle: "Monumental Minimalism · Seed ridge-4192",
    cards: [["golden", "Golden dawn"], ["emerald", "Daylight"], ["lavender", "Lavender dusk"], ["midnight", "Midnight"]]
      .map(([id, name]) => [resolve(folder, `light-${id}.png`), name]),
  });
}

async function recording(browser, device, climate) {
  const { page, client } = await studio(browser, device);
  const name = `ascent-and-reveal-${device}-${climate}`;
  try {
    await environment(page, climate);
    await press(page, "Base Camp view");
    await press(page, "Hide controls");
    await page.addStyleTag({ content: cleanStyle });
    await captureMP4({ client, name, device, output, scratch, minimum: 120 }, async () => {
      await page.waitForTimeout(850);
      await press(page, "Preview complete ascent and reveal");
      if (climate === "clouds") {
        await page.waitForFunction(() => Number(document.querySelector(".landscape").dataset.ascentPosition) > 2.86);
        await page.screenshot({ path: resolve(output, "above-the-clouds-portrait.png") });
      }
      await waitPosition(page, 3);
      await page.waitForTimeout(1800);
    });
  } finally {
    await page.close();
  }
}

async function performanceReview(browser) {
  const samples = [];
  for (const device of Object.keys(views)) {
    for (const combined of [false, true]) samples.push(...await profile(browser, device, combined));
  }
  writeFileSync(resolve(output, "performance.json"), JSON.stringify(samples, null, 2) + "\n");
  const raster = await profile(browser, "portrait", true, 1);
  writeFileSync(resolve(output, "portrait-raster-control.json"), JSON.stringify(raster, null, 2) + "\n");
  console.table(samples.concat(raster).filter(({ phase }) => ["complete", "grand", "final"].includes(phase)));
}

async function run() {
  mkdirSync(output, { recursive: true });
  const browser = await chromium.launch({
    executablePath: process.env.DAILYPEAK_CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe",
    args: ["--no-sandbox", "--disable-backgrounding-occluded-windows"],
  });
  try {
    if (command === "baseline") await comparison(browser, "before");
    else if (command === "comparison") await comparison(browser, "after");
    else if (command === "verify") await verify(browser);
    else if (command === "gallery") await gallery(browser);
    else if (command === "record") {
      await recording(browser, "desktop", "clear");
      await recording(browser, "portrait", "clear");
      await recording(browser, "portrait", "clouds");
    } else if (command === "profile") await performanceReview(browser);
    else throw Error(`Unknown review command ${command}`);
  } finally {
    await browser.close();
  }
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
