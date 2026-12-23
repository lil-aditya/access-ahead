# Vendored: agentify-website skill

This folder is an unmodified copy of `skills/agentify-website/` from
https://github.com/cognizant-ai-labs/agentic-web at commit `6d14439`,
licensed under the Apache License 2.0 (see `LICENSE`).

It provides the browser runtime (`runtime/`, itself a patched copy of nsdeploy's runtime,
see `runtime/README.md` and `runtime/LICENSE.txt`) and the build and check scripts
(`scripts/build_network.mjs`, `scripts/serve_site.mjs`, `scripts/check_partner.mjs`).
Access Ahead copies `runtime/` into each site unchanged; see `tools/sync.mjs`.
