// Deploy all six sites to Cloudflare Pages in one go, each on its own origin.
//
//   npx --yes wrangler login        (once: opens a browser to sign in to Cloudflare)
//   node tools/deploy.mjs           (create the projects, build for them, test, deploy, check)
//   node tools/deploy.mjs --dry-run (print what it would do, change nothing online)
//
// Options:
//   --prefix <text>      Put text before every project name, such as your name, if the
//                        default names are taken: --prefix ada gives ada-access-ahead, ...
//   --keep-production    Leave the working copy pointing at the hosted origins afterwards.
//   --checker <folder>   A checkout of cognizant-ai-labs/agentic-web: after the upload, run
//                        the challenge's conformance check on every hosted site, as judges
//                        will (tools/conformance.mjs --env production). AGENTIC_WEB_CHECKOUT
//                        works too.
//
// Each project's address is https://<project>.pages.dev, unless Cloudflare gives another,
// which the script reads back and uses. The sites' networks, manifests and security headers
// are then rebuilt for those addresses before anything is uploaded.
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { PAGES_PROJECTS, ROOT, SKILL, loadConfig, existingSites, option } from "./project.mjs";
import { fillLinks } from "./fill-links.mjs";

const dryRun = process.argv.includes("--dry-run");
const keepProduction = process.argv.includes("--keep-production");
const prefix = option("prefix", "");
const checker = option("checker", process.env.AGENTIC_WEB_CHECKOUT || null);
const PROJECTS = PAGES_PROJECTS;

/**
 * Run a command, showing it, and give its output. Stops the deploy on failure unless allowed.
 */
function run(command, args, {allowFail = false, quiet = false, online = false} = {}) {
  const shown = `${command} ${args.join(" ")}`;
  console.log(`\n$ ${shown}`);
  if (dryRun && online) {
    console.log("  (dry run: not run)");
    return {status: 0, out: ""};
  }
  const result = spawnSync(command, args, {cwd: ROOT, encoding: "utf8", shell: process.platform === "win32"});
  const out = `${result.stdout || ""}${result.stderr || ""}`;
  if (!quiet) {
    process.stdout.write(out);
  }
  if (result.status !== 0 && !allowFail) {
    console.error(`\nERROR: this step failed: ${shown}`);
    process.exit(1);
  }
  return {status: result.status, out: out};
}

const npx = process.platform === "win32" ? "npx.cmd" : "npx";
const wrangler = args => run(npx, ["--yes", "wrangler", ...args], {online: true, allowFail: true});

const config = await loadConfig();
const sites = existingSites(config);
const names = Object.fromEntries(sites.map(([key]) => [key, prefix ? `${prefix}-${PROJECTS[key]}` : PROJECTS[key]]));
for (const [key, name] of Object.entries(names)) {
  if (!/^[a-z0-9][a-z0-9-]{0,56}$/.test(name)) {
    console.error(`ERROR: "${name}" (${key}) is not a valid Pages project name: lower-case letters, digits and dashes.`);
    process.exit(1);
  }
}

// 1. Signed in?
if (!dryRun) {
  const who = run(npx, ["--yes", "wrangler", "whoami"], {allowFail: true});
  if (who.status !== 0 || /not authenticated|You are not logged in/i.test(who.out)) {
    console.error("\nERROR: not signed in to Cloudflare. Run: npx --yes wrangler login");
    process.exit(1);
  }
}

// 2. Create the projects (an existing one is fine) and read back each address.
const origins = {};
for (const [key, name] of Object.entries(names)) {
  const created = wrangler(["pages", "project", "create", name, "--production-branch", "main"]);
  const found = created.out.match(/https:\/\/([a-z0-9-]+\.pages\.dev)/i);
  origins[key] = found ? `https://${found[1].toLowerCase()}` : `https://${name}.pages.dev`;
}
if (!dryRun) {
  const list = run(npx, ["--yes", "wrangler", "pages", "project", "list"], {allowFail: true, quiet: true}).out;
  for (const [key, name] of Object.entries(names)) {
    const line = list.split(/\r?\n/).find(l => l.includes(` ${name} `) || l.includes(`│ ${name}`));
    const domain = line && line.match(/([a-z0-9-]+\.pages\.dev)/i);
    if (domain) {
      origins[key] = `https://${domain[1].toLowerCase()}`;
    }
  }
}
console.log("\nThe sites will be at:");
for (const [key, origin] of Object.entries(origins)) {
  console.log(`  ${key.padEnd(8)} ${origin}`);
}

// 3. Build for those origins and check everything.
const configPath = path.join(ROOT, "sites.config.json");
const raw = JSON.parse(readFileSync(configPath, "utf8"));
raw.environments.production = {...raw.environments.production, ...origins};
if (!dryRun) {
  writeFileSync(configPath, `${JSON.stringify(raw, null, 2)}\n`);
}
const node = process.execPath;
const restoreLocal = () => {
  if (!keepProduction && !dryRun) {
    run(node, ["tools/origins.mjs", "--env", "local"], {quiet: true});
    run(node, ["tools/build-all.mjs"], {quiet: true});
    console.log("\nThe working copy points at the local origins again (use --keep-production to keep the hosted ones).");
  }
};
if (dryRun) {
  console.log("\n(dry run: sites.config.json not changed; build and checks below use the local origins)");
} else {
  run(node, ["tools/origins.mjs", "--env", "production"]);
}
run(node, ["tools/sync.mjs"], {quiet: true});
run(node, ["tools/build-all.mjs"], {quiet: true});
run(node, ["tools/build-all.mjs", "--check"], {quiet: true});
const tests = run(node, ["--test", "tests/*.test.mjs", "access-kit/tests/*.test.mjs"], {quiet: true, allowFail: true});
if (tests.status !== 0) {
  console.error(tests.out.split("\n").filter(l => /^not ok|# (pass|fail)/.test(l)).join("\n"));
  restoreLocal();
  console.error("\nERROR: tests failed; nothing was deployed.");
  process.exit(1);
}
console.log("  build, checks and tests: OK");

// 4. Upload each folder.
for (const [key, site] of sites) {
  const up = wrangler(["pages", "deploy", site.folder, "--project-name", names[key], "--branch", "main", "--commit-dirty=true"]);
  if (up.status !== 0) {
    restoreLocal();
    console.error(`\nERROR: uploading ${site.folder} failed; see above. Sites already uploaded stay online.`);
    process.exit(1);
  }
}

// 5. Check the live sites the way another agentic website's browser would.
let failed = false;
if (!dryRun) {
  for (const [key, site] of sites) {
    const url = `${origins[key]}/${site.network}`;
    const args = [path.join(SKILL, "scripts", "check_partner.mjs"), url];
    if (key !== "planner") {
      args.push("--origin", origins.planner);
    }
    const checked = run(node, args, {allowFail: true, quiet: true});
    const ok = checked.status === 0;
    failed ||= !ok;
    console.log(`  ${ok ? "OK  " : "FAIL"} ${url}${ok ? "" : `\n${checked.out.split("\n").filter(l => /ERROR|WARNING/.test(l)).join("\n")}`}`);
  }
}
// 6. Put the hosted addresses into the submission texts.
if (!dryRun) {
  const filled = await fillLinks(origins);
  console.log(filled.length ? `\nThe hosted addresses are now in ${filled.join(" and ")}.` : "\nThe submission texts already have these addresses.");
}

// 7. Optionally, the challenge's own conformance check on the hosted sites.
if (!dryRun && checker && !failed) {
  const conformance = run(node, ["tools/conformance.mjs", "--env", "production", "--checker", checker, "--out", path.join(ROOT, "conformance-reports")], {allowFail: true});
  failed ||= conformance.status !== 0;
} else if (!checker) {
  console.log("\nTip: give --checker <agentic-web checkout> to run the challenge's conformance check on the hosted sites.");
}
restoreLocal();
console.log(failed
  ? "\nDeployed, but a live check failed (a new site can take a minute to appear: run the deploy again)."
  : `\nDone. Start here: ${origins.planner}/`);
process.exit(failed ? 1 : 0);
