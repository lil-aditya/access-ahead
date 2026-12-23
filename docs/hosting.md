# Hosting Access Ahead

The seven sites must be on **seven different origins** (scheme, host and port). That is what
makes them separate agentic websites: the planner gets a consent card for each venue and the streets service, and
the browser keeps each site's storage, keys and bridge frames apart. Seven paths on one
domain would be one origin and would not demonstrate cross-site linking.

Each `sites/<name>/` folder is a self-contained static site with a `_headers` file in the
Netlify / Cloudflare Pages format. It sends:

- `Access-Control-Allow-Origin: *` on the public agent files only;
- the sandbox CSP for the runtime's worker;
- a strict page CSP with Trusted Types.

Any static host works if it sends the same headers.

## 1. Pick the seven addresses first

The origins are written into the networks, manifests and CSPs at build time, so choose them
before deploying. With Cloudflare Pages each project gets `https://<project>.pages.dev`, so
the address is known from the project name:

| Site | Folder | Example project | Origin |
| --- | --- | --- | --- |
| Access Ahead | `sites/planner` | `access-ahead` | `https://access-ahead.pages.dev` |
| Saltgrass Café | `sites/cafe` | `saltgrass-cafe` | `https://saltgrass-cafe.pages.dev` |
| Wrenmouth Sea Museum | `sites/museum` | `wrenmouth-sea-museum` | `https://wrenmouth-sea-museum.pages.dev` |
| Gull Street Playhouse | `sites/theatre` | `gull-street-playhouse` | `https://gull-street-playhouse.pages.dev` |
| Wrenmouth Streets | `sites/streets` | `wrenmouth-streets` | `https://wrenmouth-streets.pages.dev` |
| Access Statement Builder | `sites/builder` | `access-statement-builder` | `https://access-statement-builder.pages.dev` |
| Wrenmouth Library | `sites/library` | `wrenmouth-library` | `https://wrenmouth-library.pages.dev` |

If a name is taken, pick another and use that origin.

## 2. Build for production

Put the seven origins in `sites.config.json` under `environments.production`, then:

```shell
node tools/origins.mjs --env production   # swaps every local origin for the https one
node tools/sync.mjs
node tools/build-all.mjs
node tools/build-all.mjs --check          # must end with "OK: every site built."
node --test "tests/*.test.mjs" "access-kit/tests/*.test.mjs"
```

`origins.mjs` rewrites each site's `config.js`, the planner's partner URLs, `link_labels`
and `allowed_peers`, and the planner's CSP. Run `node tools/origins.mjs --env local` to go
back to local checks.

## 3. Deploy each folder

**Cloudflare Pages** (needs a free Cloudflare account; `wrangler` opens a browser to sign in once):

```shell
npx wrangler pages deploy sites/planner --project-name access-ahead
npx wrangler pages deploy sites/cafe --project-name saltgrass-cafe
npx wrangler pages deploy sites/museum --project-name wrenmouth-sea-museum
npx wrangler pages deploy sites/theatre --project-name gull-street-playhouse
npx wrangler pages deploy sites/streets --project-name wrenmouth-streets
npx wrangler pages deploy sites/builder --project-name access-statement-builder
```

Or let `node tools/deploy.mjs` do all of it: create the projects, rebuild for their real
addresses, test, upload and check. Add `--checker <agentic-web checkout>` to finish with
the challenge's own conformance check on the hosted sites (step 4).

**Netlify** works the same way, with `npx netlify deploy --dir sites/cafe --prod` per site
(rename each site in the Netlify dashboard first, so its `*.netlify.app` origin matches
`sites.config.json`).

## 4. Check the live sites

From the agentic-web skill, as a browser on another site would see them:

```shell
node vendor/agentify-website/scripts/check_partner.mjs https://saltgrass-cafe.pages.dev/saltgrass_cafe --origin https://access-ahead.pages.dev
node vendor/agentify-website/scripts/check_partner.mjs https://wrenmouth-sea-museum.pages.dev/wrenmouth_sea_museum --origin https://access-ahead.pages.dev
node vendor/agentify-website/scripts/check_partner.mjs https://gull-street-playhouse.pages.dev/gull_street_playhouse --origin https://access-ahead.pages.dev
node vendor/agentify-website/scripts/check_partner.mjs https://wrenmouth-streets.pages.dev/wrenmouth_streets --origin https://access-ahead.pages.dev
node vendor/agentify-website/scripts/check_partner.mjs https://access-statement-builder.pages.dev/statement_builder
node vendor/agentify-website/scripts/check_partner.mjs https://access-ahead.pages.dev/access_ahead
```

Then run the challenge's own conformance check on the hosted sites, as judges will. It
opens each page in headless Chrome and needs no key; with `CONFORMANCE_OTARI_API_KEY` set
(a key with a low spending limit) it also makes one real model request per site:

```shell
git clone --depth 1 https://github.com/cognizant-ai-labs/agentic-web ../agentic-web
node tools/conformance.mjs --checker ../agentic-web --env production
```

Then open the planner, press **Ask all four sites** (no key needed), and try the
assistant with your own key. In the browser's Network panel, the other sites receive only
GET requests for their public files.

## 5. Get listed (optional)

Other builders find agentic websites through the
[Agentic Websites list](https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/agentic_websites.md)
(pull requests welcome) and the [NANDA Index](https://nandaindex.org/). The network URLs
to give are the origin followed by the network name, such as
`https://access-ahead.pages.dev/access_ahead`.
