// Opt-in browser smoke test: not part of `npm test` (which runs
// gameplay.test.cjs). With Playwright installed and the dev server running
// at http://127.0.0.1:4388, run:
//   PLAYER_BROWSER=1 node --test tests/player-browser.test.cjs
// PLAYER_BROWSER_EXECUTABLE may point at a Chromium binary when using
// playwright-core from an isolated external workspace.
const { test } = require("node:test");
const assert = require("node:assert/strict");

async function waitForPanelText(page, pattern) {
  const deadline = Date.now() + 15_000;
  while (Date.now() < deadline) {
    const text = await page.locator(".daily-panel").innerText().catch(() => "");
    if (pattern.test(text)) return;
    await page.waitForTimeout(200);
  }
  assert.fail(`panel did not show ${pattern}`);
}

async function waitForInputValue(page, label, value) {
  const deadline = Date.now() + 15_000;
  while (Date.now() < deadline) {
    const current = await page.getByLabel(label, { exact: true }).inputValue().catch(() => "");
    if (current === value) return;
    await page.waitForTimeout(200);
  }
  assert.fail(`expected ${label} to become ${JSON.stringify(value)}`);
}

test("player browser two-tab transaction flow at compact height", async (t) => {
  if (!process.env.PLAYER_BROWSER) return t.skip("set PLAYER_BROWSER=1 to run browser QA");
  let chromium;
  try { ({ chromium } = require("playwright")); }
  catch { try { ({ chromium } = require("playwright-core")); } catch { return t.skip("playwright is not installed"); } }
  const executablePath = process.env.PLAYER_BROWSER_EXECUTABLE;
  const browser = await chromium.launch(executablePath ? { executablePath } : {});
  try {
    const context = await browser.newContext({ viewport: { width: 320, height: 394 } });
    const page = await context.newPage();
    const other = await context.newPage();
    // Official route with the committed empty manifest: safe unavailability,
    // never fixture substitution (skipped only if a developer populated the
    // local manifest with approved editions).
    const fs = require("node:fs");
    const manifest = JSON.parse(fs.readFileSync(require.resolve("../content/published-editions.json"), "utf8"));
    if (Array.isArray(manifest) && manifest.length === 0) {
      await page.goto("http://127.0.0.1:4388/");
      await page.locator(".daily-panel").filter({ hasText: "temporarily unavailable" }).waitFor({ state: "visible", timeout: 15_000 });
    }
    await page.goto("http://127.0.0.1:4388/dev/gameplay?date=2026-12-20");
    // The development fixture form and the startup/Skip controls are
    // required here: none of them may be silently swallowed.
    assert.equal(await page.locator(".daily-date").count(), 1, "fixture date form is present in development");
    const tools = page.locator(".fixture-tools summary");
    await tools.click();
    await page.getByLabel("Fixture date").waitFor({ state: "visible" });
    await tools.click();
    const begin = page.getByRole("button", { name: "Begin" });
    await begin.waitFor({ state: "visible" });
    await begin.click();
    await page.getByRole("button", { name: "Trail signs" }).click();
    await page.getByRole("button", { name: "Eastbound" }).click();
    await page.getByRole("button", { name: "Continue" }).click();
    const skip = page.getByRole("button", { name: "Skip ascent" });
    await skip.waitFor({ state: "visible" });
    await skip.click();
    await page.getByRole("button", { name: "Tree permits" }).click();
    const panel = await page.locator(".daily-panel").boundingBox();
    const date = await page.locator(".daily-date").boundingBox().catch(() => null);
    assert.ok(panel, "gameplay panel is present");
    if (date) assert.ok(date.y + date.height <= panel.y + 1 || date.y >= panel.y + panel.height,
      "fixture date controls must not overlap the gameplay panel");
    await page.getByLabel("Recall answer").fill("Pine");
    await page.getByRole("button", { name: "Add", exact: true }).click();
    await waitForPanelText(page, /1 of 10 guesses/);
    await page.getByLabel("Recall answer").fill("Alder");
    await page.getByRole("button", { name: "Add", exact: true }).click();
    await waitForPanelText(page, /2 of 10 guesses/);

    // A second tab in the same origin/context sees the durable draft.
    await other.goto("http://127.0.0.1:4388/dev/gameplay?date=2026-12-20");
    await waitForPanelText(other, /2 of 10 guesses/);
    assert.equal(await other.getByLabel("Guess 1", { exact: true }).inputValue(), "Pine");

    // Hold the real Web Lock for this run in the first tab, then edit from
    // the second: the transaction must wait, then apply exactly once.
    const runKey = await page.evaluate(() =>
      Object.keys(localStorage).find((key) => key.startsWith("dailypeak:")));
    assert.ok(runKey, "durable run key is present");
    const barrier = page.evaluate(async (key) => {
      await navigator.locks.request(key, { mode: "exclusive" },
        () => new Promise((resolve) => { window.__releaseBarrier = resolve; }));
    }, runKey);
    barrier.catch(() => {});
    await page.waitForTimeout(500);
    await other.getByLabel("Guess 1", { exact: true }).fill("Oak");
    await other.keyboard.press("Tab");
    await other.waitForTimeout(750);
    assert.equal(await other.getByLabel("Guess 1", { exact: true }).inputValue(), "Pine",
      "edit cannot commit while the run lock is held by the other tab");
    await page.evaluate(() => { window.__releaseBarrier?.(); });
    await barrier;
    await waitForInputValue(other, "Guess 1", "Oak");
    assert.equal(await page.getByLabel("Guess 1", { exact: true }).inputValue(), "Oak");

    // Removing the durable key in one tab puts the other into neutral
    // recovery instead of resurrecting the old attempt; an explicit reload
    // then starts fresh with the key still absent.
    await other.evaluate((key) => localStorage.removeItem(key), runKey);
    const recovery = page.locator(".daily-panel").filter({ hasText: "Saved attempt needs review" });
    await recovery.waitFor({ state: "visible", timeout: 15_000 });
    await page.getByRole("button", { name: "Reload saved attempt" }).click();
    await page.getByRole("button", { name: "Begin" }).waitFor({ state: "visible", timeout: 15_000 });
    assert.equal(await page.evaluate((key) => localStorage.getItem(key), runKey), null,
      "recovery reload does not resurrect the removed attempt");
  } finally { await browser.close(); }
});
