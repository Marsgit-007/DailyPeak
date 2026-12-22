// Offline editorial validation CLI (D05). Report-only by default for drafts
// and synthetic samples (prints diagnostics, never confers eligibility);
// --strict treats publication-blocking errors (including unapproved draft
// editions inside a publication manifest) as failures with exit code 1.
// Structural validation never fetches URLs and never verifies facts: human
// editorial approval remains mandatory and is recorded on each edition.
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

require.extensions[".ts"] = (module, file) => module._compile(ts.transpileModule(fs.readFileSync(file, "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, file);

const { validateManifest, summarizeSchedule } = require("../game/editorial.ts");

const MAX_FILE_BYTES = 5_000_000;

function fail(message) {
  console.error(`ERROR ${message}`);
  process.exit(1);
}

function main() {
  const args = process.argv.slice(2);
  const strict = args.includes("--strict");
  const baselineAt = args.indexOf("--baseline");
  const baselinePath = baselineAt >= 0 ? args[baselineAt + 1] : undefined;
  const file = args.find((arg, i) => !arg.startsWith("--") && args[i - 1] !== "--baseline");
  if (!file) fail("usage: validate-content.cjs <file> [--strict] [--baseline <prior-manifest>]");
  if (baselineAt >= 0 && !baselinePath) fail("--baseline requires a prior manifest path");

  const readJson = (target) => {
    let stat;
    try { stat = fs.statSync(target); } catch { fail(`cannot read ${target}`); }
    if (stat.size > MAX_FILE_BYTES) fail(`${target} exceeds ${MAX_FILE_BYTES} bytes`);
    try { return JSON.parse(fs.readFileSync(target, "utf8")); }
    catch (error) { fail(`malformed JSON in ${target}: ${error.message}`); }
  };

  const raw = readJson(file);
  if (!Array.isArray(raw)) fail(`${file} must contain a JSON array of editions`);
  const baseline = baselinePath ? readJson(baselinePath) : undefined;
  if (baseline !== undefined && !Array.isArray(baseline)) fail(`baseline ${baselinePath} must contain a JSON array of editions`);

  const { editions, diagnostics } = validateManifest(raw, baseline ? { baseline } : {});
  const all = [...diagnostics];
  if (strict) {
    for (const edition of editions) {
      if (edition.status === "draft")
        all.push({ edition: edition.date ?? "unscheduled", version: edition.version, field: "status", severity: "error", code: "unapproved-edition",
          message: `Edition ${edition.date}@${edition.version} is not human-approved and cannot appear in a publication manifest.` });
    }
  }

  // Per-edition counts keyed by exact date@version; diagnostics without a
  // version (manifest-wide, e.g. multiple-current for a date) are reported
  // separately below and never folded into the first edition of that date.
  const byEdition = new Map();
  for (const edition of editions) {
    const key = `${edition.date}@${edition.version}`;
    byEdition.set(key, { edition, errors: 0, reviews: 0 });
  }
  const manifestWide = [];
  for (const d of all) {
    const row = d.edition && d.version ? byEdition.get(`${d.edition}@${d.version}`) : undefined;
    if (row) { if (d.severity === "error") row.errors += 1; else row.reviews += 1; }
    else manifestWide.push(d);
  }
  console.log(`validate-content ${strict ? "[strict]" : "[report-only]"} ${file}: ${editions.length} edition(s) decoded`);
  for (const { edition, errors, reviews } of byEdition.values())
    console.log(`EDITION ${edition.date}@${edition.version} status=${edition.status} rules=${edition.rulesVersion} errors=${errors} reviews=${reviews}`);
  if (editions.length === 0) console.log("EDITION (none) manifest is empty");
  console.log(`MANIFEST-WIDE diagnostics=${manifestWide.length}`);
  for (const d of all) {
    const where = [d.edition ? (d.version ? `${d.edition}@${d.version}` : d.edition) : undefined, d.challengeId].filter(Boolean).join(" ");
    console.log(`${d.severity === "error" ? "ERROR" : "REVIEW"}${where ? ` [${where}]` : ""} ${d.field}: ${d.message} (${d.code})`);
  }
  const summary = summarizeSchedule(editions);
  console.log(`COVERAGE scheduled=${summary.scheduledDates.length} (${summary.scheduledDates[0] ?? "-"}..${summary.scheduledDates.at(-1) ?? "-"}) reserves=${summary.reserveCount} approved=${summary.approvedCount} drafts=${summary.draftCount}`);
  console.log(`GAPS ${summary.gaps.length}${summary.gaps.length ? `: ${summary.gaps.slice(0, 20).join(", ")}${summary.gaps.length > 20 ? ", …" : ""}` : " none"}`);
  const errors = all.filter((d) => d.severity === "error").length;
  console.log(`RESULT errors=${errors} reviews=${all.length - errors} mode=${strict ? "strict" : "report-only"}`);
  if (strict && errors > 0) process.exit(1);
}

main();
