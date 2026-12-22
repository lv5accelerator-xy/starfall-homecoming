# STARFALL HOMECOMING (星骸归航)

[简体中文](README.md) | **English**

[![Deploy Pages](https://github.com/lv5accelerator-xy/starfall-homecoming/actions/workflows/deploy-pages.yml/badge.svg?branch=main)](https://github.com/lv5accelerator-xy/starfall-homecoming/actions/workflows/deploy-pages.yml)

Pick up hope among the ruins of the stars, and rebuild a home over a long voyage. A Chinese-language idle management game built around deep-space salvage, fleet automation, starport building and a main story. Native HTML / CSS / JavaScript, with no framework and no build step; it runs locally in the browser.

> This game was originally called *Starport Scavenger* (星港拾荒者). v3 uses the new name. The old v2 is retired; old saves can be inherited in the v3 settings.

**[▶ Play online](https://lv5accelerator-xy.github.io/starfall-homecoming/)**

| Station | Voyage | Residents |
| --- | --- | --- |
| ![Station: scanning beacon and next goal](docs/readme/home-1280.webp) | ![Voyage: routes and expeditions](docs/readme/voyage-1280.webp) | ![Residents: starport residents and relationships](docs/readme/residents-1280.webp) |

## Gameplay

- **Scanning and fleet**: scan beacons to salvage stardust, build four kinds of facilities (drones, light sails, foundries and relay rings), and raise output through milestones and research.
- **Run routes**: choose an industry, salvage or exploration route for each run, favoring offline production, manual scanning or exploration.
- **Exploration and ship modules**: send ships to wrecks and routes, bring back samples, and fit and upgrade five ship modules.
- **Six-chapter story**: it starts with a message nobody received, leads to stations that lost contact, and ends with a choice of three endings. Story choices are always yours; nothing is chosen automatically.
- **Starport and residents**: repair the starport, meet residents' needs, push long-term projects forward and read residents' letters.
- **Long voyages**: three routes with different conditions and supply plans; the records you bring back go into the archive.
- **Jumps**: reset the current run for star cores, gradually unlocking automatic purchases, budgets and priorities, automatic research and repeat dispatch.
- **After the ending**: visiting ships, tides, regulars, the starport chronicle and drift commissions keep going, with no deadlines.
- **Cloud saves (optional)**: sign in with Google to sync saves across devices and submit feedback; without signing in, the game is still fully playable offline.

## Current version

**v3 "Scavenger Route" (拾荒航线) 3.49.1 "Relay Kit Repricing" (中继环行装调价)**
In the jump kit, the price of bringing deep-space relays now rises with their number, with at most 80 per jump, so the kit can no longer earn cores. See the [3.49.1 notes](patch-notes/v3-3.49.1.md). The previous release, 3.49.0 "Jump Kit", let a jump after the ending spend star cores to bring one ship type along; see the [3.49.0 notes](patch-notes/v3-3.49.0.md).

v3 is the only game entry: the site root and the old `v2.html` both lead to v3. The source of the old **v2.3.0 "Promise of Homecoming" (归航之约)** has been removed from the repository; it can still be downloaded from the history archive on GitHub Releases.

For the full change history see the [Patch Notes](patch-notes/README.md); version summaries for v0.25–v2.3 have moved to [Version summaries](docs/VERSION_HISTORY.md).

## Running locally

No dependencies to install:

```bash
git clone https://github.com/lv5accelerator-xy/starfall-homecoming.git
cd starfall-homecoming
python -m http.server 8000
```

Then open <http://localhost:8000/v3/>. Double-clicking `v3/index.html` also runs the core game, but the browser may restrict module scripts or cloud features.

## Saves

- Progress is saved automatically in the browser. A backup is made every 5 minutes; the latest 3 automatic backups are kept, plus the latest 3 made manually or before a restore. JSON saves can be imported and exported.
- When the page goes to the background, the visual loop pauses; when you return, earnings are made up from the real time that passed. Offline earnings cap at 8 hours.
- Google sign-in and Firebase cloud saves are optional; if the cloud services are unavailable, the local game is not affected.
- When a new version loads an old save, it fills in newly added fields automatically. Old v2 saves can be inherited in the settings.

## Repository layout

| Path | Contents |
| --- | --- |
| `site/index.html`, `site/v2.html` | Site root and the old v2 address; both forward to v3 |
| `v3/` | Entry and modules for the new "Scavenger Route" |
| `firebase-config.js`, `firestore.rules`, `firebase/` | Sign-in, cloud saves, feedback and optional server-side aggregation |
| `assets/` | Compressed game textures and original background music |
| `tests/`, `scripts/` | Numeric, browser and mobile regressions; unified check script |
| `docs/` | Cloud, operations, maintenance and acceptance docs, see the [docs index](docs/README.md) |
| `patch-notes/` | Per-version change notes (version ZIPs are on [GitHub Releases](https://github.com/lv5accelerator-xy/starfall-homecoming/releases)) |
| `.github/` | Pages deployment and PR check workflows |

## Development and testing

The [public-site acceptance script](scripts/verify-public-v324.cjs) writes screenshots and reports to local `public-audit/` by default. Do not commit this generated directory; curated validation records stay in `docs/validation/`.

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
