const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { mkdirSync, writeFileSync } = require("node:fs");
const { resolve } = require("node:path");
const { chromium } = require(process.env.DAILYPEAK_PLAYWRIGHT || "playwright");

const [command = "verify", port = 3000] = process.argv.slice(2);
const output = process.env.DAILYPEAK_ASCENT_REVIEW || __dirname;
const scratch = resolve(process.env.DAILYPEAK_ASCENT_SCRATCH || ".next/ascent-review");
const views = { desktop: { width: 1440, height: 900 }, portrait: { width: 390, height: 844 } };
const press = (page, name) => page.locator("button").filter({ hasText: new RegExp(`^${name}$`) }).evaluate((node) => node.click());
const select = (page, id, value) => page.locator("#" + id).selectOption(String(value));
const fill = (page, id, value) => page.locator("#" + id).fill(String(value));
const position = (page) => page.locator(".landscape").evaluate((node) => Number(node.dataset.ascentPosition));
const camera = (page) => page.locator("[data-mountain-camera]").getAttribute("transform");
const outline = (page) => page.locator("[data-mountain-outline]").getAttribute("d");
const waitPosition = (page, value) => page.waitForFunction((value) =>
  Number(document.querySelector(".landscape").dataset.ascentPosition) === value, value);

async function open(page, name) {
  const summary = page.locator("summary").filter({ has: page.getByText(name, { exact: true }) });
  if (!await summary.evaluate((node) => node.parentElement.open)) await summary.click();
}

async function setup(browser, device, performance = false, portraitDpr = 3) {
  const mobile = device === "portrait";
  const page = await browser.newPage({
    viewport: views[device], hasTouch: mobile, isMobile: mobile,
    deviceScaleFactor: performance && mobile ? portraitDpr : 1,
  });
  const client = await page.context().newCDPSession(page);
  if (performance && mobile) await client.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await page.goto(`http://localhost:${port}`);
  await page.waitForFunction(() => document.querySelector(".landscape")?.dataset.cameraRenderer === "canvas");
  for (const section of ["Cinematic Camera", "Lighting timeline", "Weather"]) await open(page, section);
  await select(page, "journey", "fullDay");
  await fill(page, "time-of-day", 830);
  await fill(page, "weather-duration", 0);
  await select(page, "weather-preset", "partly");
  return { page, client };
}

async function verify(browser) {
  const { page } = await setup(browser, "portrait");
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  try {
    await open(page, "Main Mountain");
    assert.equal(await page.locator("#mountain-treatment").inputValue(), "monumental");
    await select(page, "ascent-duration", 800);
    for (const archetype of ["alpine", "emerald", "twin"]) {
      await select(page, "mountain-archetype", archetype);
      await press(page, "Base Camp view");
      const path = await outline(page);
      const base = await camera(page);
      await press(page, "Ascend to Ridge");
      await page.waitForFunction(() => {
        const p = Number(document.querySelector(".landscape").dataset.ascentPosition);
        return p > .08 && p < .95;
      });
      assert.notEqual(await camera(page), base);
      await waitPosition(page, 1);
      const ridge = await camera(page);
      assert.equal(await outline(page), path);
      await press(page, "Ascend to Summit");
      await page.waitForFunction(() => {
        const p = Number(document.querySelector(".landscape").dataset.ascentPosition);
        return p > 1.08 && p < 1.95;
      });
      await waitPosition(page, 2);
      assert.notEqual(await camera(page), ridge);
      assert.equal(await outline(page), path);
      assert.equal(await page.locator("[data-ascent-foreground]").getAttribute("opacity"), "0.000");
      const projection = await page.locator("[data-mountain-outline]").evaluate((node) => {
        const box = node.getBBox();
        const matrix = node.getScreenCTM();
        return { xScale: matrix.a, yScale: matrix.d, height: box.height * matrix.d, screen: innerHeight };
      });
      assert.ok(Math.abs(projection.xScale - projection.yScale) < .003);
      assert.ok(projection.height > projection.screen);
      await press(page, "Return to Base Camp");
      await waitPosition(page, 0);
      assert.equal(await camera(page), base);
    }

    await select(page, "mountain-archetype", "alpine");
    await select(page, "mountain-framing", "full");
    assert.equal(await page.locator(".landscape").getAttribute("data-cinematic"), null);
    await select(page, "mountain-framing", "base");
    await fill(page, "mountain-horizontal", 12);
    const manual = await camera(page);
    await select(page, "ascent-duration", 5000);
    await press(page, "Ascend to Ridge");
    assert.equal(await camera(page), manual);
    await page.waitForFunction(() => Number(document.querySelector(".landscape").dataset.ascentPosition) > .13);
    const inFlight = await position(page);
    const worldPath = await outline(page);
    await select(page, "weather-preset", "overcast");
    assert.ok(await position(page) >= inFlight);
    assert.equal(await outline(page), worldPath);
    await press(page, "Pause ascent");
    const paused = await position(page);
    await page.waitForTimeout(220);
    assert.equal(await position(page), paused);
    await page.setViewportSize({ width: 844, height: 390 });
    await page.waitForFunction(() => document.querySelector(".landscape").clientWidth === 844);
    assert.equal(await position(page), paused);
    await press(page, "Play ascent");
    await page.waitForFunction((paused) => Number(document.querySelector(".landscape").dataset.ascentPosition) > paused + .025, paused);
    await page.evaluate(() => {
      Object.defineProperty(document, "hidden", { configurable: true, value: true });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    const suspended = await position(page);
    await page.waitForTimeout(260);
    assert.equal(await position(page), suspended);
    await page.evaluate(() => {
      delete document.hidden;
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await page.waitForFunction((suspended) => Number(document.querySelector(".landscape").dataset.ascentPosition) > suspended + .02, suspended);
    await press(page, "Return to Base Camp");
    const redirected = await position(page);
    assert.ok(redirected > suspended && redirected < 1);
    await select(page, "ascent-duration", 800);
    await waitPosition(page, 0);
    await fill(page, "ascent-timeline", 66);
    assert.equal(await position(page), 1.32);
    await page.getByRole("switch", { name: "Show camera path", exact: true }).check();
    assert.equal(await page.locator("[data-ascent-path]").count(), 1);
    await page.setViewportSize(views.portrait);
    await select(page, "ascent-duration", 2500);
    await select(page, "ascent-clouds", "curated");
    await press(page, "Play");
    const sun = await page.locator("[data-sun]").evaluate((node) => node.style.transform);
    await press(page, "Preview complete ascent");
    await press(page, "Hide controls");
    assert.equal(await page.locator("[data-ascent-path]").count(), 0);
    await page.waitForFunction(() => Number(document.querySelector(".landscape").dataset.ascentCloud) > .42);
    await waitPosition(page, 2);
    assert.notEqual(await page.locator("[data-sun]").evaluate((node) => node.style.transform), sun);
    await page.waitForFunction(() => Number(document.querySelector(".landscape").dataset.ascentCloud) === 0);
    await press(page, "Show controls");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.waitForFunction(() => [...document.querySelectorAll("label")].some((label) =>
      label.textContent.includes("Reduced-motion preview") && label.querySelector("input")?.checked));
    await press(page, "Base Camp view");
    await press(page, "Ascend to Ridge");
    assert.equal(await position(page), 1);
    await press(page, "Ascend to Summit");
    assert.equal(await position(page), 2);
    assert.deepEqual(errors, []);
    console.log("Verified both climbs for all three archetypes, manual entry, pause/resume, resize, tab suspension, retargeting, scrub, guides, cloud traversal, time continuity, and reduced motion.");
  } finally {
    await page.close();
  }
}

async function record(browser, device, variant) {
  const { page, client } = await setup(browser, device);
  const name = `ascent-${device}-${variant}`;
  try {
    if (variant === "cloud") {
      await select(page, "weather-preset", "overcast");
      await select(page, "ascent-clouds", "curated");
      await select(page, "ascent-duration", 5000);
      await press(page, "Ridge view");
    }
    if (variant === "reduced") await page.getByRole("switch", { name: "Reduced-motion preview", exact: true }).check();
    await press(page, "Hide controls");
    await page.addStyleTag({ content: ".preview-button { visibility: hidden !important; }" });
    await captureMP4({ client, name, device, output, scratch, minimum: variant === "reduced" ? 3 : 50 }, async () => {
      await page.waitForTimeout(750);
      if (variant === "reduced") {
        await press(page, "Ascend to Ridge");
        await page.waitForTimeout(1800);
        await press(page, "Ascend to Summit");
      } else if (variant === "cloud") {
        await press(page, "Ascend to Summit");
        await page.waitForFunction(() => Number(document.querySelector(".landscape").dataset.ascentCloud) > .52);
        await page.screenshot({ path: resolve(output, "cloud-traversal-portrait.png") });
      } else {
        await press(page, "Preview complete ascent");
      }
      await waitPosition(page, 2);
      await page.waitForTimeout(1000);
    });
  } finally {
    await page.close();
  }
}

async function captureMP4({ client, name, device, output, scratch, minimum = 50 }, sequence) {
  const directory = resolve(scratch, name);
  mkdirSync(directory, { recursive: true });
  const frames = [];
  const capture = ({ data, metadata, sessionId }) => {
    frames.push({ data, timestamp: metadata.timestamp });
    client.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
  };
  client.on("Page.screencastFrame", capture);
  await client.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: 1440, maxHeight: 900, everyNthFrame: 1 });
  let end;
  try {
    await sequence();
    end = Date.now() / 1000;
  } finally {
    await client.send("Page.stopScreencast");
    client.off("Page.screencastFrame", capture);
  }
  const captured = frames.filter(({ timestamp }) => Number.isFinite(timestamp));
  assert.ok(captured.length >= minimum, `too few screencast frames for ${name}`);
  const list = ["ffconcat version 1.0"];
  captured.forEach(({ data, timestamp }, index) => {
    const filename = `${String(index).padStart(5, "0")}.jpg`;
    writeFileSync(resolve(directory, filename), Buffer.from(data, "base64"));
    list.push(`file ${filename}`, "option framerate 1000",
      `duration ${Math.max(.009, (captured[index + 1]?.timestamp ?? end) - timestamp).toFixed(6)}`);
  });
  list.push(list.at(-3), "option framerate 1000");
  writeFileSync(resolve(directory, "frames.txt"), list.join("\n") + "\n");
  execFileSync("ffmpeg", ["-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", resolve(directory, "frames.txt"),
    "-vf", `fps=${device === "portrait" ? 30 : 60},scale=trunc(iw/2)*2:trunc(ih/2)*2,format=yuv420p`,
    "-c:v", "libx264", "-crf", "19", "-movflags", "+faststart", resolve(output, name + ".mp4")], { stdio: "inherit" });
  console.log(name, captured.length, "captured frames");
}

async function diagnostics(browser) {
  const { page } = await setup(browser, "desktop");
  try {
    await page.getByRole("switch", { name: "Show camera path", exact: true }).check();
    await fill(page, "ascent-timeline", 54);
    await page.locator(".inspector-scroll").evaluate((node) => { node.scrollTop = 0; });
    await page.screenshot({ path: resolve(output, "camera-diagnostics.png"), style: ".masthead, .scene-meta, .scene-caption { visibility: hidden; }" });
  } finally {
    await page.close();
  }
}

async function profile(browser, device, combined, held = false) {
  const { page } = await setup(browser, device, true);
  try {
    await open(page, "Effect visibility & quality");
    await select(page, "weather-quality", device === "portrait" ? "balanced" : "high");
    if (combined) {
      for (const section of ["Spatial fog", "Wind & living details"]) await open(page, section);
      await fill(page, "environment-intensity", 100);
      await fill(page, "weather-cover", 85);
      await fill(page, "weather-rain", 100);
      await fill(page, "weather-snow", 85);
      await fill(page, "weather-fog", 60);
      await fill(page, "weather-windSpeed", 65);
      await fill(page, "camera-fog-near", 70);
      await fill(page, "camera-fog-foreground", 58);
      await fill(page, "camera-fog-coverage", 79);
    }
    if (held) await press(page, "Ridge view");
    await press(page, "Play");
    await press(page, "Hide controls");
    await page.waitForTimeout(500);
    const sample = await page.evaluate((held) => new Promise((resolve) => {
      const svg = document.querySelector(".landscape");
      const world = document.querySelector("[data-mountain-camera]");
      const intervals = [];
      const artwork = [];
      let first;
      let previous;
      let transform = world.getAttribute("transform");
      let updates = 0;
      function tick(now) {
        const position = Number(svg.dataset.ascentPosition);
        if (held || position > 0) {
          first ??= now;
          if (previous !== undefined) intervals.push(now - previous);
          previous = now;
          artwork.push(Number(svg.dataset.paintFps));
          const next = world.getAttribute("transform");
          if (next !== transform) updates++;
          transform = next;
        }
        if (held ? now - first < 5000 : position < 2) return requestAnimationFrame(tick);
        const duration = now - first;
        intervals.sort((a, b) => a - b);
        artwork.sort((a, b) => a - b);
        const percentile = (values, p) => values[Math.floor((values.length - 1) * p)];
        const round = (value) => Number(value.toFixed(2));
        resolve({
          duration: round(duration), callbacksPerSecond: round(intervals.length * 1000 / duration),
          p95Ms: round(percentile(intervals, .95)), p99Ms: round(percentile(intervals, .99)),
          cameraUpdatesPerSecond: round(updates * 1000 / duration), atmospherePaintMedian: percentile(artwork, .5),
          quality: svg.dataset.quality, dpr: window.devicePixelRatio,
        });
      }
      const preview = [...document.querySelectorAll("button")].find((node) => node.textContent === "Preview complete ascent");
      if (!held) preview.click();
      requestAnimationFrame(tick);
    }), held);
    return { device, scenario: combined ? "combined weather" : "ordinary weather", ...sample };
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
      await record(browser, "desktop", "complete");
      await record(browser, "portrait", "complete");
      await record(browser, "portrait", "cloud");
      await record(browser, "portrait", "reduced");
      await diagnostics(browser);
    } else if (command === "diagnostics") await diagnostics(browser);
    else if (command === "profile" || command === "profile-held") {
      const held = command === "profile-held";
      const samples = [];
      for (const device of Object.keys(views)) {
        for (const combined of [false, true]) samples.push(await profile(browser, device, combined, held));
      }
      writeFileSync(resolve(output, held ? "performance-held.json" : "performance.json"), JSON.stringify(samples, null, 2) + "\n");
      console.table(samples);
    } else throw Error(`Unknown review command ${command}`);
  } finally {
    await browser.close();
  }
}

module.exports = { captureMP4, setup, open, press, select, fill, position, camera, outline, waitPosition, views };
if (require.main === module) {
  run().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
