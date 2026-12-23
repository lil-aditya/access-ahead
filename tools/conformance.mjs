// Run the challenge's own conformance check (conformance/check_site.mjs in
// cognizant-ai-labs/agentic-web) on every site, and sum up the results.
//
// The check is not copied into this project: give a checkout of agentic-web with
// --checker, or set AGENTIC_WEB_CHECKOUT.
//
//   git clone --depth 1 https://github.com/cognizant-ai-labs/agentic-web ../agentic-web
//   node tools/serve.mjs &
//   node tools/conformance.mjs --checker ../agentic-web [--only planner,cafe] [--out <folder>]
//   node tools/conformance.mjs --checker ../agentic-web --env production
//
// With --env local (the default), each site is checked on this computer with --local-site,
// so start tools/serve.mjs first. With --env production, the hosted https origins in
// sites.config.json are checked, as judges will check them.
//
// The check reads model keys only from CONFORMANCE_* variables, such as
// CONFORMANCE_OTARI_API_KEY, and sends one real model request per site when one is set.
// Without one it skips that request, and a site can still pass. Chrome comes from --chrome,
// the CHROME variable, or the usual places.
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { existingSites, loadConfig, option } from "./project.mjs";

const checker = option("checker", process.env.AGENTIC_WEB_CHECKOUT || null);
const script = checker ? path.resolve(checker, "conformance", "check_site.mjs") : null;
if (!script || !existsSync(script)) {
  console.error("Give a checkout of https://github.com/cognizant-ai-labs/agentic-web with --checker <folder>, or set AGENTIC_WEB_CHECKOUT.");
  process.exit(2);
}
const env = option("env", "local");
const only = option("only");
const chrome = option("chrome");
const out = option("out", path.join(process.cwd(), "conformance-reports"));
const config = await loadConfig();
const origins = config.environments[env];
if (!origins) {
  console.error(`No environment "${env}" in sites.config.json.`);
  process.exit(2);
}
await mkdir(out, {recursive: true});

/**
 * Run the check on one site.
 *
 * :param url: The site's folder URL.
 * :return: {code, text}: the exit code and everything the check printed.
 */
function check(url) {
  const args = [script, url];
  if (env === "local") {
    args.push("--local-site");
  }
  if (chrome) {
    args.push("--chrome", chrome);
  }
  return new Promise(resolve => {
    const child = spawn(process.execPath, args, {cwd: path.dirname(path.dirname(script)), stdio: ["ignore", "pipe", "pipe"]});
    let text = "";
    child.stdout.on("data", chunk => {
      text += chunk;
    });
    child.stderr.on("data", chunk => {
      text += chunk;
    });
    child.on("close", code => resolve({code: code, text: text}));
  });
}

const rows = [];
for (const [name] of existingSites(config).filter(([n]) => !only || only.split(",").includes(n))) {
  const origin = origins[name];
  if (!origin) {
    console.log(`${name}: no ${env} origin in sites.config.json; skipped.`);
    continue;
  }
  const url = `${origin}/`;
  console.log(`${name}: checking ${url} ...`);
  const {code, text} = await check(url);
  const file = path.join(out, `${name}.txt`);
  await writeFile(file, text);
  const lines = text.split(/\r?\n/);
  const result = lines.filter(l => l.startsWith("Result:")).pop() || `no result (exit ${code})`;
  const flagged = lines.filter(l => /^(FAIL|REVIEW|WARN) /.test(l)).map(l => l.replace(/\s+/g, " "));
  rows.push({name: name, code: code, result: result, flagged: flagged, file: file});
  console.log(`  ${result}`);
  for (const line of flagged) {
    console.log(`  ${line}`);
  }
  console.log(`  report: ${file}`);
}
const failed = rows.filter(r => r.code !== 0);
console.log(`\n${rows.length - failed.length} of ${rows.length} sites pass the conformance check${failed.length ? `; failed: ${failed.map(r => r.name).join(", ")}` : "."}`);
process.exit(failed.length ? 1 : 0);
