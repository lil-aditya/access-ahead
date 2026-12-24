// Put the hosted addresses into the submission texts, docs/devpost-description.md,
// docs/listing.md and the README. They are written with the addresses tools/deploy.mjs creates by default
// (https://<project>.pages.dev); this swaps in the real ones, such as prefixed projects.
// deploy.mjs runs it after a deploy. By hand, after filling in the production origins in
// sites.config.json:
//
//   node tools/fill-links.mjs
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { PAGES_PROJECTS, ROOT, loadConfig } from "./project.mjs";

const DOCS = ["docs/devpost-description.md", "docs/listing.md", "README.md"];

/**
 * Replace each site's Cloudflare Pages address, default or prefixed, with its hosted origin.
 *
 * :param origins: site key -> hosted origin, such as https://ada-access-ahead.pages.dev.
 *     Sites without one are left as they are.
 * :param docs: The documents, relative to the project root or absolute.
 * :return: The documents that changed.
 */
export async function fillLinks(origins, docs = DOCS) {
  const changed = [];
  for (const doc of docs) {
    const file = path.resolve(ROOT, doc);
    const before = await readFile(file, "utf8");
    let text = before;
    for (const [key, project] of Object.entries(PAGES_PROJECTS)) {
      const origin = String(origins[key] || "").replace(/\/+$/, "");
      if (!/^https:\/\//.test(origin)) {
        continue;
      }
      text = text.replace(new RegExp(`https://(?:[a-z0-9-]+-)?${project}\\.pages\\.dev`, "g"), origin);
    }
    if (text !== before) {
      await writeFile(file, text);
      changed.push(doc);
    }
  }
  return changed;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const config = await loadConfig();
  const changed = await fillLinks(config.environments.production || {});
  console.log(changed.length ? `Updated ${changed.join(" and ")}.` : "Nothing to change: no https production origins, or the texts already have them.");
}
