const assert = require("node:assert/strict");
const { mkdirSync, readFileSync, writeFileSync } = require("node:fs");
const { resolve } = require("node:path");
const { chromium } = require(process.env.DAILYPEAK_PLAYWRIGHT || "playwright");
const { captureMP4, setup, open, press, select, fill, position, camera, outline, waitPosition, views } =
  require("../iteration-3e/review.cjs");

const [command = "verify"] = process.argv.slice(2);
const output = resolve(process.env.DAILYPEAK_REVEAL_REVIEW || __dirname);
const scratch = resolve(process.env.DAILYPEAK_REVEAL_SCRATCH || ".next/reveal-review");
const presets = {
  golden: "Golden Triumph", midnight: "Midnight Summit", storm: "Above the Storm",
  frozen: "Frozen Horizon", lavender: "Lavender Victory", emerald: "Emerald Serenity",
};
const toggle = (page, name) => page.getByRole("switch", { name, exact: true });
const cleanStyle = ".preview-button, .reveal-skip { visibility: hidden !important; }";

async function studio(browser, device, performance, portraitDpr) {
  const trial = await setup(browser, device, performance, portraitDpr);
  await open(trial.page, "Summit Reveal");
  return trial;
}

async function verify(browser) {
  const { page } = await studio(browser, "portrait");
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  try {
    await open(page, "Main Mountain");
    await select(page, "reveal-duration", 2500);
    await page.evaluate(() => { window.revealOutline = document.querySelector("[data-mountain-outline]"); });
    for (const archetype of ["alpine", "emerald", "twin"]) {
      await select(page, "mountain-archetype", archetype);
      await press(page, "Summit view");
      const starting = await camera(page);
      const shape = await outline(page);
      await press(page, "Preview successful reveal");
      await page.waitForFunction(() => Number(document.querySelector(".landscape").dataset.ascentElevation) > 1.07);
      await waitPosition(page, 3);
      assert.equal(await outline(page), shape);
      assert.notEqual(await camera(page), starting);
      const geometry = await page.locator("[data-mountain-outline]").evaluate((node) => {
        const bounds = node.getBoundingClientRect();
        const matrix = node.getScreenCTM();
        return { left: bounds.left, right: bounds.right, top: bounds.top, bottom: bounds.bottom,
          scaleX: matrix.a, scaleY: matrix.d, width: innerWidth, height: innerHeight };
      });
      assert.ok(Math.abs(geometry.scaleX - geometry.scaleY) < .005);
      assert.ok(geometry.left > -2 && geometry.right < geometry.width + 2 && geometry.top > 0 && geometry.bottom < geometry.height);
    }
    await select(page, "mountain-archetype", "alpine");
    await select(page, "reveal-preset", "storm");
    await press(page, "Restart reveal");
    await waitPosition(page, 2);
    const weather = await page.locator("#weather-preset").inputValue();
    const stormOutline = await outline(page);
    await page.evaluate(() => { window.revealOutline = document.querySelector("[data-mountain-outline]"); });
    await select(page, "reveal-duration", 6000);
    await press(page, "Play");
    const sun = await page.locator("[data-sun]").evaluate((node) => node.style.transform);
    await press(page, "Play reveal");
    await page.waitForFunction(() => Number(document.querySelector(".landscape").dataset.ascentCloud) > .45);
    await press(page, "Pause reveal");
    const paused = await position(page);
    await page.waitForTimeout(160);
    assert.equal(await position(page), paused);
    assert.ok(await page.evaluate(() => window.revealOutline === document.querySelector("[data-mountain-outline]")));
    await page.setViewportSize({ width: 844, height: 390 });
    assert.equal(await position(page), paused);
    await page.setViewportSize(views.portrait);
    await press(page, "Play reveal");
    await page.waitForFunction((paused) => Number(document.querySelector(".landscape").dataset.ascentPosition) > paused + .022, paused);
    await press(page, "Hide controls");
    await page.getByRole("button", { name: "Skip cinematic reveal" }).focus();
    await page.keyboard.press("Enter");
    await waitPosition(page, 3);
    assert.equal(await page.locator("#weather-preset").inputValue(), weather);
    assert.notEqual(await page.locator("[data-sun]").evaluate((node) => node.style.transform), sun);
    assert.equal(await outline(page), stormOutline);
    await press(page, "Show controls");
    await toggle(page, "Completed route").check();
    assert.equal(await page.locator("[data-reveal-route]").getAttribute("opacity"), "0.630");
    await toggle(page, "Summit flag").uncheck();
    assert.equal(await page.locator("[data-reveal-flag]").count(), 0);
    await toggle(page, "Results safe-area preview").check();
    await press(page, "Hide controls");
    assert.ok(await page.getByRole("heading", { name: "Summit reached" }).isVisible());
    for (const label of ["Share", "Challenge", "Continue"]) {
      assert.ok(await page.getByRole("button", { name: label, exact: true }).isDisabled());
    }
    await press(page, "Show controls");
    await toggle(page, "Results safe-area preview").uncheck();
    await toggle(page, "Cloud traversal").uncheck();
    await fill(page, "reveal-timeline", 35);
    assert.equal(await position(page), 2.35);
    await page.waitForFunction(() => Number(document.querySelector(".landscape").dataset.ascentCloud) === 0);
    await select(page, "ascent-duration", 800);
    await select(page, "reveal-duration", 2500);
    const origin = await outline(page);
    await press(page, "Preview complete ascent and reveal");
    await page.waitForFunction(() => Number(document.querySelector(".landscape").dataset.ascentPosition) > .1);
    await page.waitForFunction(() => Number(document.querySelector(".landscape").dataset.ascentPosition) > 1.1);
    await waitPosition(page, 3);
    assert.equal(await outline(page), origin);
    await page.emulateMedia({ reducedMotion: "reduce" });
    const reduced = toggle(page, "Reduced-motion reveal preview");
    await reduced.waitFor();
    await page.waitForFunction(() => [...document.querySelectorAll("label")].some((label) =>
      label.textContent.includes("Reduced-motion reveal preview") && label.querySelector("input")?.checked));
    await press(page, "Preview successful reveal");
    assert.equal(await position(page), 3);
    assert.deepEqual(errors, []);
    console.log("Verified reveal geometry across three archetypes, live weather continuity, pause and resume, rotation, skip, timeline, cloud toggle, landmarks, results placeholders, complete climb and reduced motion.");
  } finally {
    await page.close();
  }
}

async function record(browser, device, preset, { complete = false, reduced = false, route = false } = {}) {
  const { page, client } = await studio(browser, device);
  const name = `reveal-${device}-${reduced ? "reduced" : preset}`;
  try {
    await select(page, "reveal-preset", preset);
    if (reduced) await toggle(page, "Reduced-motion reveal preview").check();
    if (route) await toggle(page, "Completed route").check();
    await press(page, complete ? "Base Camp view" : "Summit view");
    await press(page, "Hide controls");
    await page.addStyleTag({ content: cleanStyle });
    await captureMP4({ client, name, device, output, scratch, minimum: reduced ? 3 : 100 }, async () => {
      await page.waitForTimeout(900);
      await press(page, complete ? "Preview complete ascent and reveal" : "Preview successful reveal");
      if (preset === "storm" && device === "portrait") {
        await page.waitForFunction(() => Number(document.querySelector(".landscape").dataset.ascentCloud) > .55);
        await page.screenshot({ path: resolve(output, "cloud-passage-portrait.png") });
      }
      await waitPosition(page, 3);
      await page.waitForTimeout(2000);
    });
  } finally {
    await page.close();
  }
}

async function compositions(browser, device) {
  const { page } = await studio(browser, device);
  const directory = resolve(scratch, "compositions");
  mkdirSync(directory, { recursive: true });
  try {
    for (const id of Object.keys(presets)) {
      await select(page, "reveal-preset", id);
      await press(page, "Skip to final composition");
      await press(page, "Hide controls");
      await page.waitForTimeout(220);
      await page.screenshot({ path: resolve(directory, `${device}-${id}.png`), style: cleanStyle });
      await press(page, "Show controls");
    }
    await select(page, "reveal-preset", "golden");
    await toggle(page, "Results safe-area preview").check();
    await press(page, "Hide controls");
    await page.screenshot({ path: resolve(output, `results-safe-area-${device}.png`), style: cleanStyle });
    if (device === "portrait") {
      await press(page, "Show controls");
      await select(page, "reveal-preset", "lavender");
      await toggle(page, "Results safe-area preview").uncheck();
      await toggle(page, "Completed route").check();
      await press(page, "Hide controls");
      await page.screenshot({ path: resolve(output, "completed-route-portrait.png"), style: cleanStyle });
    }
  } finally {
    await page.close();
  }
  const desktop = device === "desktop";
  const width = desktop ? 448 : 273;
  const sheet = await browser.newPage({ viewport: { width: 3 * width + 104, height: 720 } });
  try {
    const cards = Object.entries(presets).map(([id, label]) => {
      const data = readFileSync(resolve(directory, `${device}-${id}.png`)).toString("base64");
      return `<figure><img src="data:image/png;base64,${data}" width="${width}" alt=""><figcaption>${label}</figcaption></figure>`;
    }).join("");
    await sheet.setContent(`<!doctype html><meta charset="utf-8"><style>
      body{margin:0;padding:28px 36px 36px;background:#203039;color:#f4edde;font:16px Arial,sans-serif}
      h1{font:36px Georgia,serif;margin:0 0 8px}p{color:#ccd5d2;margin:0 0 24px}
      section{display:grid;grid-template-columns:repeat(3,${width}px);gap:18px 16px}
      figure{margin:0}img{display:block;border-radius:6px}figcaption{margin-top:8px}
    </style><h1>Above the Clouds</h1><p>Alpine Peak · Monumental Minimalism · ${desktop ? "Desktop" : "Portrait mobile"} resting compositions</p>
    <section>${cards}</section>`);
    await sheet.screenshot({ path: resolve(output, `reveal-contact-${device}.png`), fullPage: true });
  } finally {
    await sheet.close();
  }
}

async function profile(browser, device, combined, portraitDpr) {
  const { page } = await studio(browser, device, true, portraitDpr);
  try {
    await open(page, "Effect visibility & quality");
    await select(page, "weather-quality", device === "portrait" ? "balanced" : "high");
    if (combined) {
      for (const section of ["Spatial fog", "Wind & living details"]) await open(page, section);
      for (const [id, value] of Object.entries({
        "environment-intensity": 100, "weather-cover": 85, "weather-rain": 100, "weather-snow": 85, "weather-fog": 60,
        "weather-windSpeed": 65, "camera-fog-near": 70, "camera-fog-foreground": 58, "camera-fog-coverage": 79,
      })) await fill(page, id, value);
    }
    await press(page, "Summit view");
    await press(page, "Play");
    await press(page, "Hide controls");
    await page.waitForTimeout(450);
    const samples = await page.evaluate(() => new Promise((resolve) => {
      const svg = document.querySelector(".landscape");
      const world = document.querySelector("[data-mountain-camera]");
      const buckets = {};
      const start = performance.now();
      let previous = start;
      let transform = world.getAttribute("transform");
      let fullStart = 0;
      let finalStart = 0;
      function sample(key, delta, updated) {
        const item = buckets[key] ??= { intervals: [], paint: [], updates: 0, duration: 0 };
        item.intervals.push(delta);
        item.paint.push(Number(svg.dataset.paintFps));
        item.updates += updated;
        item.duration += delta;
      }
      function tick(now) {
        const delta = now - previous;
        previous = now;
        const pose = Number(svg.dataset.ascentPosition);
        const next = world.getAttribute("transform");
        const updated = Number(transform !== next);
        transform = next;
        if (!fullStart) {
          sample("summit", delta, updated);
          if (now - start >= 2500) {
            const play = [...document.querySelectorAll("button")].find((node) => node.textContent === "Preview complete ascent and reveal");
            play.click();
            fullStart = now;
          }
        } else if (pose < 3) {
          sample("complete", delta, updated);
          if (pose < 2) sample("ascent", delta, updated);
          if (svg.dataset.revealPhase === "Cloud passage") sample("cloud", delta, updated);
          if (svg.dataset.revealPhase === "Grand reveal") sample("grand", delta, updated);
        } else {
          if (!finalStart) finalStart = now;
          else sample("final", delta, updated);
        }
        if (!finalStart || now - finalStart < 2500) return requestAnimationFrame(tick);
        const round = (n) => Math.round(n * 100) / 100;
        const percentile = (array, fraction) => array.sort((a, b) => a - b)[Math.floor((array.length - 1) * fraction)];
        resolve(Object.entries(buckets).map(([phase, bucket]) => ({
          phase, durationMs: round(bucket.duration), callbacksPerSecond: round(bucket.intervals.length * 1000 / bucket.duration),
          cameraUpdatesPerSecond: round(bucket.updates * 1000 / bucket.duration),
          atmospherePaintMedian: percentile(bucket.paint, .5), p95Ms: round(percentile(bucket.intervals, .95)),
          p99Ms: round(percentile(bucket.intervals, .99)), quality: svg.dataset.quality, dpr: devicePixelRatio,
        })));
      }
      requestAnimationFrame(tick);
    }));
    return samples.map((row) => ({ device, conditions: combined ? "combined" : "ordinary", ...row }));
  } finally {
    await page.close();
  }
}

async function run() {
  mkdirSync(output, { recursive: true });
  const browser = await chromium.launch({
    executablePath: process.env.DAILYPEAK_CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe",
    args: ["--no-sandbox", "--disable-backgrounding-occluded-windows"],
  });
  try {
    if (command === "verify") await verify(browser);
    else if (command === "record") {
      await record(browser, "desktop", "golden", { complete: true });
      await record(browser, "portrait", "emerald", { complete: true });
      await record(browser, "portrait", "midnight");
      await record(browser, "desktop", "storm");
      await record(browser, "portrait", "storm");
      await record(browser, "portrait", "frozen");
      await record(browser, "portrait", "lavender", { route: true });
      await record(browser, "portrait", "golden", { reduced: true });
    } else if (command === "compositions") {
      for (const device of Object.keys(views)) await compositions(browser, device);
    } else if (command === "profile") {
      const samples = [];
      for (const device of Object.keys(views)) {
        for (const combined of [false, true]) samples.push(...await profile(browser, device, combined));
      }
      writeFileSync(resolve(output, "performance.json"), JSON.stringify(samples, null, 2) + "\n");
      console.table(samples);
    } else throw Error(`Unknown review command ${command}`);
  } finally {
    await browser.close();
  }
}

module.exports = { profile };
if (require.main === module) {
  run().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
