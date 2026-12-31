# PureDhamma Cosmos

**An interactive 3D/2D knowledge cosmos and full scholarly reader for [PureDhamma.net](https://puredhamma.net/) English essays**, built in the [DhammaAtlas](https://dhamma.lankaatlas.org/) and [LankaAtlas.org](https://lankaatlas.org/) ecosystem.

- **Planned Subdomain:** `puredhamma.lankaatlas.org` *(in development — source & local build in this repository)*
- **LankaAtlas Main Portal:** https://lankaatlas.org/
- **DhammaAtlas Portal:** https://dhamma.lankaatlas.org/ ([Quote Verifier](https://dhamma.lankaatlas.org/verify/))
- **Public Read-Only MCP Endpoint (No API Key):** https://mcp.lankaatlas.org/api/mcp

## Coverage & Verified Dataset

| Metric | Count |
| --- | ---: |
| Published PureDhamma essays | 855 |
| Total words indexed & readable | 1,488,205 |
| Topic clusters | 24 |
| Directed essay-to-essay cross-links | 6,609 |
| Pāli / canonical concepts aligned (`dhamma-ontology` + PureDhamma glossary) | 188 |
| Unique Tipiṭaka Suttas cited (via SuttaCentral) | 678 (SN 332, AN 157, KN 80, MN 73, DN 20, Abhidhamma 16) |
| Lazy-loaded cleaned essay reader shards | 18 (SHA-256 verified) |

## Features

- **3D WebGL Armillary Cosmos (Three.js)** with instanced rendering for all 855 essay stars, smooth drag-to-orbit, scroll-to-zoom, PageRank sizing, curved outbound/inbound citation arcs, and orbital Pāli concept & Tipiṭaka Sutta satellite nodes.
- **2D Interactive SVG Constellation Map** toggle (and automatic fallback when WebGL is unavailable).
- **Multi-Lens Explorer**: diacritic-insensitive search (e.g., `sanna` matches `Saññā`), 24 color-coded Topic Clusters, 188 Pāli Concepts with external [Digital Pāḷi Dictionary](https://dpdict.net/) links, and 678 Tipiṭaka Suttas filterable by Nikāya with direct [SuttaCentral](https://suttacentral.net/) links.
- **Full Cleaned Scholarly Reader**: lazy-loads cleaned essay HTML on demand with Dark Ink / Palm-leaf Parchment toggle, adjustable typography, collapsible Table of Contents, clickable internal PureDhamma cross-links that navigate directly inside the Cosmos with back-history, and inbound/outbound citation lists.

## Machine-Readable & AI Access

- **Ecosystem Discovery:** [`https://lankaatlas.org/llms.txt`](https://lankaatlas.org/llms.txt) · [`https://lankaatlas.org/llms-full.txt`](https://lankaatlas.org/llms-full.txt) · [`https://lankaatlas.org/ecosystem.json`](https://lankaatlas.org/ecosystem.json) · [`https://lankaatlas.org/sitemap.xml`](https://lankaatlas.org/sitemap.xml)
- **DhammaAtlas Discovery:** [`https://dhamma.lankaatlas.org/llms.txt`](https://dhamma.lankaatlas.org/llms.txt) · [`https://dhamma.lankaatlas.org/sitemap.xml`](https://dhamma.lankaatlas.org/sitemap.xml)
- **Public Read-Only MCP Endpoint:** `https://mcp.lankaatlas.org/api/mcp` ([Health](https://mcp.lankaatlas.org/healthz))

## Reproduce & Run Locally

```bash
# 1. Scrape all published PureDhamma pages via the WordPress REST API
npm run scrape

# 2. Build core.json, 18 lazy essay reader shards, and SHA-256 manifest
npm run build:data

# 3. Verify all SHA-256 hashes, graph edges, and reader HTML safety
npm run verify:data

# 4. Run unit tests
npm test

# 5. Start the interactive Cosmos dev server (or build static dist)
npm run dev
npm run build
```

## Provenance & Approval

Scraped politely via the public WordPress REST API (`https://puredhamma.net/wp-json/wp/v2/pages`) with owner approval for archival and in-app reader display. Every essay preserves its canonical `puredhamma.net` URL, publication/revision dates, and SHA-256 snapshot provenance in `data/raw/scrape-manifest.json`.
