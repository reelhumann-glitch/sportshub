# SportsHub and Sport-O-Hub for Nuvio

Choose how you want to run the add-on. Both options use your configured AIOStreams sports sources.

| Version | Who runs it? | Get started |
| --- | --- | --- |
| **SportsHub · Docker** | Run on your own Linux server or NAS (AMD64 or ARM64) using Docker Compose or Portainer. | **[Docker setup wizard](https://reelhumann-glitch.github.io/sportshub/docker.html)** · [Installation and updates](docker/README.md) |
| **SportsHub · GitHub and Cloudflare** | You connect your GitHub repository to Cloudflare Workers and manage your own copy. | **[Set up on Cloudflare](https://reelhumann-glitch.github.io/sportshub/)** · [Update Worker](https://reelhumann-glitch.github.io/sportshub/update.html) |
| **Sport-O-Hub · Hosted beta** | We run the service. You choose your catalogs and get a private Nuvio link. No GitHub or Cloudflare account required. | **[Open hosted Sport-O-Hub](https://sportshub-hosted-beta.sportshub-live.workers.dev/)** |

Already using the hosted beta? Use your private management link to change settings. Updates are automatic. [Hosted service documentation](hosted/README.md)

## SportsHub 1.0.1 · Self-hosted with GitHub and Cloudflare

To upgrade, use the updater above and deploy to your existing Worker with `--keep-vars`. Keep the same install URL. Refresh the add-on in your player to load changed rows.

In the setup wizard, open **Favourites**, search by team or league, and select one or more teams. Copy the generated JSON to the Cloudflare Worker variable `SPORTHUB_FAVOURITES`. To clear all teams, remove that variable. Live games come first, followed by today's upcoming games in kickoff order. You can change the order of the row, include teams outside your selected sports, or show only live or upcoming games. If your player caches the row list, turn off **Hide the row when empty** to keep it available between games.

Favourites filters the existing schedule and provider listings. Teams need to be identifiable in the event data. A confirmed kickoff may appear for ten minutes while streams become available.

The rest of this guide covers your own SportsHub installation. The setup wizard walks you through AIOStreams, catalog selection, GitHub and Cloudflare deployment, and installation in Nuvio.

**[Set up self-hosted SportsHub](https://reelhumann-glitch.github.io/sportshub/)** · [Update your SportsHub Worker](https://reelhumann-glitch.github.io/sportshub/update.html) · [Changelog](CHANGELOG.md)

### Missing streams or seeing different results across devices?

Playback settings can change which streams appear and how they’re sorted. If streams are missing, try these settings one at a time. Names and availability vary by app and device.

In SportsHub, choose **No minimum** for resolution or enable **Keep streams with unknown resolution**. In your playback app, try the following.

- Turn on **Preserve Addon Results & Order**.
- Set **Stream Sort** to **Default**.
- Turn off **Cached Only**.

Cached-only and resolution filters can hide live streams, especially when the source doesn’t report video quality. Reopen the same event after each change to compare the results.

<details>
<summary>Manual browser setup and troubleshooting</summary>

## Deploy in your browser

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https%3A%2F%2Fgithub.com%2Freelhumann-glitch%2Fsportshub)

1. Click **Deploy to Cloudflare**, connect your GitHub account, and choose a Worker name.
2. Paste your configured AIOStreams manifest URL into `AIOSTREAMS_MANIFEST_URL` and click **Deploy**.
3. For custom catalogs, language preferences, or a time zone other than New York, add the wizard’s `SPORTHUB_CATALOGS`, `SPORTHUB_STREAM_LANGUAGES`, or `SPORTHUB_TIME_ZONE` values under **Workers & Pages → Settings → Variables and Secrets** as text variables. Save and deploy your changes.
4. Copy your Worker’s HTTPS address, append `/manifest.json`, and open it in your browser to check that it returns the SportsHub manifest.
5. In Nuvio, open **Settings → Addons → Add Addon**, paste the SportsHub manifest URL, and install it. Open **Live Now** or **Upcoming Today** to check the setup.

### Optional AIOStreams template

1. **Configure each addon first.** Open its own setup page, save the options you want, and copy its configured manifest URL. Repeat for every addon you plan to use.
2. Open the [raw AIOStreams template](https://raw.githubusercontent.com/reelhumann-glitch/sportshub/main/aiostreams-template.json). Use that URL for a template URL import. For a file import, save the raw page as `aiostreams-template.json` and select that file in the template picker.
3. Start a fresh sports configuration, paste at least one configured addon manifest into its matching field, and save. The template supplies its own addon list and preserves upstream stream labels.
4. Copy the new AIOStreams manifest URL into your Cloudflare `AIOSTREAMS_MANIFEST_URL` secret.

The template offers Nuvio Live Sports, CNCVerse, PenguPlay, StremVerse, and Nebula Sports. SportsHub applies its own sport, league, language, and playback filters. Install the SportsHub manifest in Nuvio to see the curated catalogs.

If you see `JSON.parse: unexpected character at line 1 column 1`, check that your file opens as JSON beginning with `{`. GitHub's regular file preview is an HTML page. Use the raw link above to get the JSON.

The template was built from scratch with blank inputs. It contains no existing manifest URLs, configuration identifiers or account credentials.


</details>

<details>
<summary>Terminal setup and technical details</summary>

## Terminal setup

You’ll need Node.js 22.12 or newer, a Cloudflare Workers account, and a configured AIOStreams manifest URL. Extract the ZIP and open a terminal in the extracted folder. In Windows PowerShell, use `npm.cmd` if `npm` is blocked by your execution policy.

```sh
npm ci
node setup.mjs
```

The setup opens Cloudflare login, deploys the Worker, and prompts for your AIOStreams manifest URL using Wrangler’s secret input. If Wrangler asks you to choose an account, select the same account throughout. Add `/manifest.json` to the HTTPS Worker URL that Wrangler prints and install it in Nuvio.

The Worker uses the default `workers.dev` route and needs no paid bindings or custom domain. If your account already has a Worker named `sportshub-addon`, change `name` in `wrangler.toml` before running setup to create a separate deployment.

## Manual setup and checks

Install dependencies with `npm ci`, sign into your own account with `npx wrangler login`, run `npm run deploy`, then set your AIOStreams manifest using `npx wrangler secret put AIOSTREAMS_MANIFEST_URL`. On Windows PowerShell, use `npx.cmd` if needed.

## Artwork and stream checks

SportsHub advertises landscape cards. Team games use matchup artwork. Combat sports, motorsport, and other event-style listings use provider artwork when available, then a promotion logo or a generated title card. Card layout depends on your Nuvio client.

Game details use a separate background with a centered league or promotion logo. If a logo is unavailable, SportsHub centers the league or sport name.

SportsHub ranks streams by language preference and resolution. Verification breaks ties at the same resolution.

When you open a game, SportsHub checks HLS playlists on trusted hosts in batches of six using the same language and quality order. It works within a request budget. It caches verified and dead results for 30 seconds per Worker instance and drops URLs that return 404, 410, or non-playlist content. Unchecked and inconclusive streams stay available. Logo fallbacks are from Wikimedia Commons ([UFC](https://commons.wikimedia.org/wiki/File:UFC_Logo.svg), [WWE](https://commons.wikimedia.org/wiki/File:WWE_Official_Logo.svg), and [Formula 1](https://commons.wikimedia.org/wiki/File:Formula_One_logo.svg)).

## Sports metadata

SportsHub uses the built-in public TheSportsDB key for fixture metadata. The [official PWHL schedule](https://www.thepwhl.com/en/schedule) works without a key and feeds Upcoming Today, Hockey, and the optional PWHL catalog.

SportsHub shares a fixture snapshot across catalogs for 10 minutes at each Cloudflare edge location and can reuse up to six hours of recent fixtures when an upstream source fails. API-Sports data refreshes at most hourly per edge location when the cache is available. The artwork renderer can use team logos supplied by addons when a metadata logo is missing or fails to load.

All catalogs are built from schedules and scoreboards. Cricket has its own catalog and also appears in Live Now and Upcoming Today when the schedule has eligible fixtures. Live Now shows confirmed live fixtures and includes recently started fixtures for up to 20 minutes while their status is still pending. SportsHub looks up matching AIOStreams entries and available streams when you open a game, so a scheduled game can appear before a stream is available.

Self-hosted operators can set `SPORTHUB_CHECK_SCOREBOARD_STREAMS` and `SPORTHUB_CHECK_LIVE_ADDON_STREAMS` to `true` to check for playable streams before showing live listings. Set `SPORTHUB_HIDE_EMPTY_LEAGUES` to `true` to show league rows only when they have live or upcoming fixtures today. Set `SPORTHUB_FAST_RESPONSES` to `true` to enable the faster response paths.

Two optional self-hosted settings default to off.

- `SPORTHUB_WAIT_FOR_ALL=true` waits for slower providers within their existing timeouts even in fast mode. This can increase lookup time when a provider is slow.
- `SPORTHUB_SAMPLE_QUALITY=true` uses Worker background tasks to inspect up to four trusted playlists per lookup. Cold results may show unknown quality. Later requests can use the same worker’s cached results for 90 seconds. If a playlist omits bitrate, one same-origin media segment per feed (up to 8 MiB) can be downloaded to estimate Mbps. This consumes additional bandwidth. Encrypted and byte-range segments are skipped. Hosted instances and runtimes without background tasks keep the existing checks.

Upcoming Today includes posted rugby, volleyball, and combat listings from WhatSportsOn. Set `SPORTHUB_POSTED_SCHEDULES=false` to disable this supplemental source.

Successful TheSportsDB pages are cached separately for 20 minutes. SportsHub fetches at most five pages at a time, pauses further TheSportsDB requests if a batch returns HTTP 429, and reuses recent pages during the pause. Fixture diagnostics count reused pages as `cached` and skipped requests as `deferred`.

- `/manifest.json` returns the install manifest.
- `/diagnostics/providers.json` reports source catalog status without returning manifest URLs. Add `?diagnostics=1` to a SportsHub stream endpoint to see counts before playlist checks.
- `npm test` runs the local tests.

For local development, copy `dev.vars.example` to `.dev.vars`, add your AIOStreams manifest URL, and run `npm run dev`. The included Atkinson Hyperlegible Next font license is in `assets/OFL.txt`.

</details>

German league fixture data from [OpenLigaDB](https://www.openligadb.de/) is licensed under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/).
