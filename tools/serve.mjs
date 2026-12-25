// Serve every Access Ahead site on its local origin, with the headers in its _headers
// file applied the way Netlify and Cloudflare Pages apply them, so a local check sees the
// same CORS and Content-Security-Policy as the hosted sites.
//
//   node tools/serve.mjs [--log requests.jsonl] [--extra-connect http://127.0.0.1:9999]
//
// --extra-connect adds an origin to each page's connect-src, for a local test router.
// --log writes one JSON line per request: site, method, path, status, Origin, and whether
// an Authorization header or a cookie was sent. It never writes a header's value.
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { readFile, realpath, stat } from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import { existingSites, loadConfig, option } from "./project.mjs";

const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml",
  ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".ico": "image/x-icon", ".txt": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8", ".woff2": "font/woff2", ".ttf": "font/ttf",
  ".osm": "application/xml; charset=utf-8",
};

/**
 * Parse a Netlify-style _headers file into rules of a path pattern and headers.
 *
 * :param text: The file's text.
 * :return: Rules, each {pattern: RegExp, headers: [[name, value]]}.
 */
export function parseHeaders(text) {
  const rules = [];
  let current = null;
  for (const raw of text.split(/\r?\n/)) {
    if (!raw.trim() || raw.trim().startsWith("#")) {
      continue;
    }
    if (!/^\s/.test(raw)) {
      const escaped = raw.trim().replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*");
      current = {source: raw.trim(), pattern: new RegExp(`^${escaped}$`), headers: []};
      rules.push(current);
    } else if (current) {
      const line = raw.trim();
      const colon = line.indexOf(":");
      current.headers.push([line.slice(0, colon).trim(), line.slice(colon + 1).trim()]);
    }
  }
  return rules;
}

/**
 * Give the headers the rules set for one path.
 *
 * :param rules: The parsed rules.
 * :param urlPath: The request path, such as "/index.html".
 * :return: Header name to value.
 */
export function headersFor(rules, urlPath) {
  const headers = {};
  for (const rule of rules) {
    if (rule.pattern.test(urlPath)) {
      for (const [name, value] of rule.headers) {
        headers[name] = value;
      }
    }
  }
  return headers;
}

const config = await loadConfig();
const env = config.environments.local;
const logFile = option("log");
const extraConnect = option("extra-connect");

for (const [name, site] of existingSites(config)) {
  const origin = new URL(env[name]);
  const root = await realpath(site.dir);
  const headersPath = path.join(root, "_headers");
  const rules = existsSync(headersPath) ? parseHeaders(readFileSync(headersPath, "utf8")) : [];
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, origin);
    let status = 200;
    const finish = (code, headers, body) => {
      status = code;
      res.writeHead(code, headers);
      res.end(req.method === "HEAD" ? undefined : body);
      if (logFile) {
        appendFileSync(logFile, JSON.stringify({
          time: Date.now(), site: name, method: req.method, path: url.pathname, status: status,
          origin: req.headers.origin || null, authorization: "authorization" in req.headers, cookie: "cookie" in req.headers,
        }) + "\n");
      }
    };
    try {
      if (!["GET", "HEAD", "OPTIONS"].includes(req.method)) {
        finish(405, {"Content-Type": "text/plain"}, "Method not allowed");
        return;
      }
      let file = path.join(root, decodeURIComponent(url.pathname));
      if (existsSync(file) && (await stat(file)).isDirectory()) {
        file = path.join(file, "index.html");
      }
      const real = existsSync(file) ? await realpath(file) : null;
      if (!real || !(real === root || real.startsWith(root + path.sep))) {
        // Like Cloudflare Pages and Netlify: a site's 404.html, with status 404.
        const notFound = path.join(root, "404.html");
        if (existsSync(notFound)) {
          finish(404, {"Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", ...headersFor(rules, url.pathname)}, await readFile(notFound));
        } else {
          finish(404, {"Content-Type": "text/plain"}, "Not found");
        }
        return;
      }
      const headers = headersFor(rules, url.pathname);
      if (extraConnect && headers["Content-Security-Policy"]) {
        headers["Content-Security-Policy"] = headers["Content-Security-Policy"].replace("connect-src ", `connect-src ${extraConnect} `);
      }
      if (req.method === "OPTIONS") {
        finish(204, headers, "");
        return;
      }
      const body = await readFile(real);
      finish(200, {
        "Content-Type": TYPES[path.extname(real).toLowerCase()] || "application/octet-stream",
        "Cache-Control": "no-store",
        ...headers,
      }, body);
    } catch (error) {
      finish(500, {"Content-Type": "text/plain"}, String(error.message || error));
    }
  });
  const host = origin.hostname === "localhost" ? "127.0.0.1" : origin.hostname.replace(/^\[|\]$/g, "");
  server.listen(Number(origin.port), host, () => {
    console.log(`${name.padEnd(8)} ${origin.href}  (${site.folder}, ${rules.length} header rules)`);
  });
}
