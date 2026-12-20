const assert = require("node:assert/strict");
const { chromium } = require(process.env.DAILYPEAK_PLAYWRIGHT || "playwright");
const { setup, open, press, fill, select, outline, camera } = require("../iteration-3e/review.cjs");

async function sample(page, name, target) {
  return page.evaluate(({ name, target }) => new Promise((resolve, reject) => {
    const svg = document.querySelector(".landscape");
    const group = svg.querySelector("[data-mountain-camera]");
    const trigger = [...document.querySelectorAll("button")].find((button) => button.textContent === name);
    const start = performance.now();
    const intervals = [];
    const art = [];
    let previous;
    let transform = group.getAttribute("transform");
    let updates = 0;
    let maxVelocity = 0;
    let peakCloud = 0;
    trigger.click();
    function tick(now) {
      if (previous !== undefined) intervals.push(now - previous);
      previous = now;
      const next = group.getAttribute("transform");
      updates += Number(next !== transform);
      transform = next;
      maxVelocity = Math.max(maxVelocity, Number(svg.dataset.kineticVelocity));
      peakCloud = Math.max(peakCloud, Number(svg.dataset.ascentCloud));
      art.push(Number(svg.dataset.paintFps));
      const elapsed = now - start;
      if (Math.abs(Number(svg.dataset.ascentPosition) - target) < 1e-7 && Number(svg.dataset.kineticVelocity) === 0) {
        intervals.sort((a, b) => a - b);
        art.sort((a, b) => a - b);
        const round = (n) => Math.round(n * 10) / 10;
        resolve({ durationMs: round(elapsed), callbackHz: round(intervals.length * 1000 / elapsed),
          cameraHz: round(updates * 1000 / elapsed), atmosphereHz: art[Math.floor(art.length / 2)],
          p95Ms: round(intervals[Math.floor((intervals.length - 1) * .95)]), maxWorldVelocity: round(maxVelocity), peakCloud: round(peakCloud) });
      } else if (elapsed > 12000) reject(new Error(`Kinetic sequence did not settle at ${target}`));
      else requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }), { name, target });
}

async function run() {
  const browser = await chromium.launch({
    executablePath: process.env.DAILYPEAK_CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe",
    args: ["--no-sandbox", "--disable-backgrounding-occluded-windows"],
  });
  const rows = [];
  try {
    for (const device of ["desktop", "portrait"]) {
      const { page } = await setup(browser, device, true);
      try {
        const errors = [];
        page.on("pageerror", (error) => errors.push(error.message));
        await open(page, "Kinetic Ascent");
        const tentRatio = await page.locator("[data-base-shelter]").evaluate((tent) =>
          tent.getBoundingClientRect().width / document.querySelector(".landscape").getBoundingClientRect().width);
        assert.ok(tentRatio >= .25 && tentRatio <= .40, `${device} tent ratio ${tentRatio}`);
        const fullScale = await outline(page);
        await select(page, "kinetic-world-scale", 5);
        assert.notEqual(await outline(page), fullScale);
        await select(page, "kinetic-world-scale", 10);
        assert.equal(await outline(page), fullScale);
        await press(page, "Close Ridge");
        const terrain = await outline(page);
        const elevation = await page.locator(".landscape").getAttribute("data-ascent-elevation");
        const close = await camera(page);
        await select(page, "kinetic-magnification", 2.5);
        assert.notEqual(await camera(page), close);
        assert.equal(await page.locator(".landscape").getAttribute("data-ascent-elevation"), elevation);
        assert.ok(await page.getByRole("meter").isVisible());
        await select(page, "kinetic-magnification", 2);
        await fill(page, "kinetic-sequence", "C");
        await press(page, "Clean kinetic preview");
        rows.push({ device, sequence: "single", ...await sample(page, "Play sequence", 1.1) });
        rows.push({ device, sequence: "perfect", ...await sample(page, "Perfect ascent", 2) });
        assert.equal(await outline(page), terrain);
        assert.equal(await page.locator(".landscape").getAttribute("data-reveal-phase"), null);
        assert.ok(rows.at(-1).maxWorldVelocity > rows.at(-2).maxWorldVelocity);
        assert.ok(rows.at(-1).peakCloud > .15);
        await press(page, "Show controls");
        await page.emulateMedia({ reducedMotion: "reduce" });
        await page.waitForFunction(() => matchMedia("(prefers-reduced-motion: reduce)").matches);
        await fill(page, "kinetic-sequence", "CIC");
        await press(page, "Play sequence");
        await page.waitForFunction(() => document.querySelector("[data-kinetic-feedback]").textContent.includes("3/3"));
        assert.equal(await page.locator(".landscape").getAttribute("data-kinetic-velocity"), "0.000");
        await page.waitForFunction(() => Math.abs(Number(document.querySelector(".landscape").dataset.ascentPosition) - 1.1) < 1e-7);
        await page.emulateMedia({ reducedMotion: "no-preference" });
        await open(page, "Summit Reveal");
        await select(page, "ascent-duration", 800);
        await select(page, "reveal-duration", 2500);
        await press(page, "Complete close ascent and reveal");
        await page.waitForFunction(() => Number(document.querySelector(".landscape").dataset.ascentPosition) === 3);
        assert.equal(await outline(page), terrain);
        assert.equal(await page.locator(".landscape").getAttribute("data-reveal-phase"), "Final composition");
        assert.deepEqual(errors, []);
      } finally {
        await page.close();
      }
    }
  } finally {
    await browser.close();
  }
  console.table(rows);
}

run().catch((error) => { console.error(error); process.exitCode = 1; });
