# Submission checklist

Everything that can be done without your accounts is done and pushed. These steps need you,
in this order. Commands are for PowerShell, run from the project folder. The deadline is
**11 January 2027, 08:00 Pacific (21:30 in India)**.

## 1. Try the assistant with a real AI key (10 minutes, a few cents)

Get an API key from Otari (the sites' default AI provider) or OpenRouter, and give it a low
spending limit. Then:

```powershell
$env:LIVE_KEY = "<your key>"
node tools/e2e/live-check.mjs
Remove-Item Env:LIVE_KEY
```

It runs the video's two chat turns on a real model, including the companion, and should end with `ALL 14 PASSED`.
The report is in `screenshots/live-check.md`, with `live-turn1.png` and `live-turn2.png`.
If anything fails, give Claude that report. For OpenRouter, add
`--provider openrouter --model <model id>`.

## 2. Put the seven sites online (15 minutes, free)

```powershell
git clone --depth 1 https://github.com/cognizant-ai-labs/agentic-web ..\agentic-web
npx --yes wrangler login
node tools/deploy.mjs --checker ..\agentic-web
```

`wrangler login` opens a browser to sign in to a free Cloudflare account. The deploy creates
the seven sites, uploads them, checks them as another site would, and runs the challenge's own
conformance check on them. It should end with `7 of 7 sites pass the conformance check` and
`Done. Start here: https://access-ahead.pages.dev/`.

- If a name is taken, add `--prefix <your name>`.
- To include the check's one real model request per site, first set
  `$env:CONFORMANCE_OTARI_API_KEY = "<your key>"`.

Afterwards, commit and push what the deploy wrote: the hosted addresses in
`sites.config.json` and, if they differ from the defaults, in the two submission texts and the README.

```powershell
gh auth switch -h github.com -u lil-aditya
git add sites.config.json docs/devpost-description.md docs/listing.md README.md
git commit -m "Record the hosted addresses"
git push
gh auth switch -h github.com -u aditya8110
```

Open https://access-ahead.pages.dev/, press **Ask all four sites**, and try the assistant
once with your key.

## 3. Record the video (under 2 minutes)

Follow [`video-script.md`](video-script.md) on the hosted sites. Windows can record the
screen with Win + Alt + R (Xbox Game Bar), or use OBS. Upload it to YouTube as **Public**.
Don't plan 24, 25 or 26 December or 1 January: the theatre is closed on those days.

## 4. Submit on Devpost

On the "Enter a Submission" page:

| Field | What to put |
| --- | --- |
| Project name | Access Ahead |
| Tagline, and each text section | From [`devpost-description.md`](devpost-description.md), section by section |
| Built with | The list under "Built with" there |
| Try it out links | https://access-ahead.pages.dev/ and https://github.com/lil-aditya/access-ahead |
| Video | Your YouTube link |
| Thumbnail | `docs/screenshots/gallery-cover.png` (3:2, made from `docs/cover.svg`) |
| Images | `docs/screenshots/gallery-*.png` (thirteen more; put `gallery-architecture.png` first, and `gallery-import.png` and `gallery-import-route.png` near the end, for "any real town"), plus `live-turn1.png` from step 1 if you like |

Keep the sites online until judging ends on 18 January. Cloudflare's free plan keeps them up.

## 5. Optional: get listed

[`listing.md`](listing.md) has the rows for the challenge's list of agentic websites, and
the details for the NANDA Index. Put your Devpost name where it says `<your Devpost name>`.
