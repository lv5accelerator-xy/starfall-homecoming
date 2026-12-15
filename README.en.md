# STARFALL HOMECOMING (星骸归航)

[简体中文](README.md) | **English**

[![Deploy Pages](https://github.com/lv5accelerator-xy/starfall-homecoming/actions/workflows/deploy-pages.yml/badge.svg?branch=main)](https://github.com/lv5accelerator-xy/starfall-homecoming/actions/workflows/deploy-pages.yml)

Pick up hope among the ruins of the stars, and rebuild a home over a long voyage. A Chinese-language idle management game built around deep-space salvage, fleet automation, starport building and multi-layer prestige loops. Native HTML / CSS / JavaScript, with no framework and no build step; it runs locally in the browser.

> This game was originally called *Starport Scavenger* (星港拾荒者). The new v3 already uses the new name; the old v2, which is no longer updated, keeps the original name.

**[▶ Play online](https://lv5accelerator-xy.github.io/starfall-homecoming/)** · [Old v2 (loads old saves)](https://lv5accelerator-xy.github.io/starfall-homecoming/v2.html)

| Station | Voyage | Residents |
| --- | --- | --- |
| ![Station: scanning beacon and next goal](docs/validation/v329-v332/after-89698b4/home-1280.webp) | ![Voyage: routes and expeditions](docs/validation/v329-v332/after-89698b4/voyage-1280.webp) | ![Residents: starport residents and relationships](docs/validation/v329-v332/after-89698b4/residents-1280.webp) |

## Gameplay

- **Beacons and fleet**: salvage stardust by hand, expand ten kinds of production facilities and set up automated production lines.
- **Research and star cores**: four tech trees with two branches each; after a deep-space jump, star cores grant long-term upgrades.
- **Fleet composition**: assign units, formations, weapons and tactical plans across industry, garrison and expedition.
- **Combat and the starport**: clear targets to collect materials, and build six production or combat annex buildings.
- **Sector expeditions**: across a five-leg voyage, choose routes, modifiers, ship equipment and temporary protocols, and take on mechanic-based bosses.
- **Prestige progression**: deep-space jumps, singularity transcendence, companion-star observation and cyclic sectors make up multiple layers of long-term goals.
- **Missions and collection**: daily/weekly commissions, route chapters, the Star Sea Codex (星海图鉴) and limited-time events.
- **Cloud features (optional)**: after connecting Google/Firebase you can sync saves across devices, join leaderboards, read announcements and submit feedback; without connecting, the game is still fully playable offline.

Visit `?expert=1`, or turn on "Show all systems" in the settings, to load the full interactions for the starport, Starrain Voyage (星雨寄航) and commissions; the two entry points share the same saves.

## Current version

**v3 "Scavenger Route" (拾荒航线) 3.36.0 "Faster Chapter One" (第一章提速)**
Chapter one now takes one jump fewer: the three starport stages cost 2, 4 and 6 cores and 3, 6 and 9 samples, and lifetime cores give a larger production bonus, so you rebuild faster after each jump. Once a chapter-five rescue voyage has a plan, the goal bar takes you straight to dispatch. The previous release, 3.35.1 "Mid-game Guidance" (中段引路), fixed the goal-bar dead ends in chapters one to four. The six chapters, three endings, save schema 32 and v2/v3 storage separation are unchanged. See the [3.36.0 notes](patch-notes/v3-3.36.0.md) and [3.35.1 notes](patch-notes/v3-3.35.1.md).

v3 is now the official main entry: the site's root address goes straight to v3. The old **v2.3.0 "Promise of Homecoming" (归航之约)** is no longer updated and stays at `v2.html` for loading old saves; old records on this device can be inherited in the v3 settings.

For the full change history see the [Patch Notes](patch-notes/README.md); version summaries for v0.25–v2.3 have moved to [Version summaries](docs/VERSION_HISTORY.md).

## Running locally

No dependencies to install:

```bash
git clone https://github.com/lv5accelerator-xy/starfall-homecoming.git
cd starfall-homecoming
python -m http.server 8000
```

Then open <http://localhost:8000/v3/> (the `index.html` in the repository root is the old v2 source file, renamed to `v2.html` on release). Double-clicking `index.html` also runs the core game, but the browser may restrict module scripts or cloud features.

## Saves

- Progress is saved automatically in the browser, with three rotating backups; full JSON saves can be imported and exported.
- When the page goes to the background, the visual loop pauses; when you return, earnings are made up from the real time that passed. Base offline earnings cap at 8 hours and can be extended with long-term upgrades.
- Google sign-in and Firebase cloud saves are optional; if the cloud services are unavailable, the local game is not affected.
- When a new version loads an old save, it fills in newly added fields automatically and does not rerun the numeric compression migration.

## Repository layout

| Path | Contents |
| --- | --- |
| `site/index.html` | Site root address; forwards to v3 |
| `index.html`, `styles.css`, `game.js` | Old v2 (no longer updated, published as `v2.html`): entry, styles, and game state/gameplay/saves/rendering |
| `game-math.js`, `v2-systems.js`, `legacy-systems.js` | Numeric safety and formatting; v2 routes/builds/seasons/companion-star stories; adapters for old systems |
| `v3/` | Entry and modules for the new "Scavenger Route" |
| `cloud-save.js`, `firebase-config.js`, `firestore.rules`, `firebase/` | Sign-in, cloud saves, leaderboards, announcements, feedback and optional server-side aggregation |
| `assets/` | Compressed game textures and original background music |
| `tests/`, `scripts/` | Numeric, browser and mobile regressions; unified check script |
| `docs/` | Cloud, operations, maintenance and acceptance docs, see the [docs index](docs/README.md) |
| `patch-notes/` | Per-version change notes (version ZIPs are on [GitHub Releases](https://github.com/lv5accelerator-xy/starfall-homecoming/releases)) |
| `.github/` | Pages deployment and PR check workflows |

## Development and testing

The maintenance tools need Node.js; it is not needed to play.

```bash
node scripts/check.cjs --quick  # daily: syntax, static checks, pure Node tests and 1/8 of the v3 browser flows
node scripts/check.cjs          # before merging: syntax, static checks and all regressions in tests/ (requires CODEX_PLAYWRIGHT_PATH)
node tests/numeric-balance.test.js   # example of a Node-only numeric test
node tests/browser-smoke.test.js     # example of a browser test; requires Playwright
```

- Static checks first need `npm install --no-save eslint@9.39.5 globals@17.14.0` (or set `CODEX_ESLINT_PATH`); if it is not installed, `lint skipped` is shown, which does not count as a pass, and the PR checks force it to run.
- Tests run in parallel by default, with `CHECK_JOBS` setting how many run at once (`CHECK_JOBS=1` runs them serially); v3 browser tests are sharded by `CHECK_V3_SHARDS`, and the check confirms that each of the 116 flows runs exactly once.
- You can pick a browser with `CODEX_CHROMIUM_PATH`; standalone WebKit is checked by both the native browser flows and `tests/v3-visual.test.js`.

## Releases

After a push to `main`, [Deploy Pages](.github/workflows/deploy-pages.yml) first fills in the historical ZIP for the current version, then, once the full test suite passes, publishes only the game's runtime files; historical ZIPs, tests and maintenance docs do not go onto the public site. Archive commits written by `GITHUB_TOKEN` do not trigger the workflow again.

## Documentation

- [Docs index](docs/README.md) · [Maintenance handoff for a new computer](docs/MAINTENANCE.md) · [Release checklist for official versions](docs/RELEASE-CHECKLIST.md)
- [Firebase, accounts and cloud saves](docs/FIREBASE-SETUP.txt) · [Announcements and player feedback](docs/COMMUNICATIONS-GUIDE.txt) · [Seasons, Analytics and secure aggregation](docs/FIREBASE-SEASONS-ANALYTICS.md)
- [Change history](patch-notes/README.md) · [Version summaries](docs/VERSION_HISTORY.md) · [Historical version downloads](历史版本/README.md)

## License

The background music, art and code are released with the project, but the repository currently includes no open-source license. Being publicly visible does not mean the content may be freely copied, modified or republished; to use it, please first contact the repository owner for permission.
