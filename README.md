# DataSabi

[![CI](https://github.com/PrinceJoseph-software/datasabi/actions/workflows/ci.yml/badge.svg)](https://github.com/PrinceJoseph-software/datasabi/actions/workflows/ci.yml) [![Live site](https://img.shields.io/badge/live-datasabi--iota.vercel.app-111113)](https://datasabi-iota.vercel.app) [![License: MIT](https://img.shields.io/badge/license-MIT-111113)](LICENSE)

**Which Nigerian data plan is really cheapest for you?**

DataSabi (formerly Dataer) compares mobile data plans by what you really pay: per GB, per day, and for a whole month of *your* usage. The biggest bundle isn't always the cheapest one. Sometimes the data expires before you can use it. Sometimes a "cheap" bundle runs out in four days and you end up buying it eight times.

Free, no sign-up, and it runs entirely in your browser. Open source under the MIT licence.

**[Use DataSabi](https://datasabi-iota.vercel.app)** · [Source code](https://github.com/PrinceJoseph-software/datasabi) · [Help keep prices current](https://github.com/PrinceJoseph-software/datasabi/issues/4) · [Report a price](https://github.com/PrinceJoseph-software/datasabi/issues/new?template=price_update.yml) · [Report a bug](https://github.com/PrinceJoseph-software/datasabi/issues/new?template=bug_report.yml) · [Releases](https://github.com/PrinceJoseph-software/datasabi/releases) · [Privacy](https://datasabi-iota.vercel.app/privacy.html)

Built in public as **ByteDrop Episode 1**. Watch the [55-second promo](docs/demo/datasabi-promo.mp4).

<p align="center">
  <img src="docs/screenshot.png" alt="DataSabi on a phone: the question 'Which data plan is really cheapest for you?' above the data use and compare-over controls" width="300">
  &nbsp;
  <img src="docs/screenshot-results.png" alt="DataSabi on a phone: plans ranked by 30-day cost, with T2 Weekly 7GB marked best value at ₦7,500" width="300">
</p>

---

## Features

- **Nigerian plans built in.** 17 popular MTN, Airtel, Glo and T2 (formerly 9mobile) plans, each with its price and a "last checked" date. Turn networks on or off.
- **Your own bundles too.** Add, edit and remove any bundle, with undo.
- **Cost for your usage.** Pick a daily use (or type your own, per day or per month) and a period of 7, 14, 30 or 90 days. DataSabi works out what each plan costs, including buying it again whenever it runs out.
- **Warnings that matter.** It tells you when the data runs out before the validity ends, and how much data expires unused.
- **Tariffs explained.** Short notes on special tariffs such as MTN mPulse (for ages 9–15) and out-of-bundle rates.
- **Share and export.** Share a comparison as a link, or download it as CSV.
- **Private by design.** No accounts, no analytics, no server. Everything stays in your own browser.

Prices change often. Always confirm a plan on your network (for example by dialling *312# on MTN) before you buy.

## How it works

DataSabi answers two questions.

### 1. Which bundle gives me the most data for my money?

Without your daily usage, bundles are ranked by **price per GB**:

```
cost per GB  = price ÷ data (GB)
cost per day = price ÷ validity (days)
```

Sizes in MB are converted using **1 GB = 1,024 MB**.

### 2. Which bundle is cheapest for how *I* actually use data?

Price per GB alone can mislead. A 25 GB monthly bundle is cheap per GB, but if you only use 300 MB a day, much of it will expire.

When you enter your daily usage, DataSabi simulates your chosen period (30 days by default) with each bundle:

1. **How long does one purchase last?** A bundle ends at whichever comes first:
   - the validity runs out, or
   - the data runs out (`data ÷ daily use`).
2. **How many times do you buy it?** `purchases = ⌈period ÷ days it lasts⌉`. If one purchase lasts longer than the period, you pay a proportional share.
3. **What does that cost?** `total = purchases × price`
4. **What is wasted?** If the validity ends first, the leftover data (`data − daily use × validity`) expires unused.

Bundles are then ranked by **total cost for the period**, cheapest first. Ties are broken by price per GB.

**Example:** at 800 MB a day, a 10 GB / 30-day bundle runs out after about 12.8 days, so you'd buy it 3 times in a month. A 25 GB / 30-day bundle lasts the full month with data left over. The bigger bundle wins, even though it costs more upfront.

### Assumptions

- You use roughly the same amount of data every day.
- You buy the same bundle again as soon as the last one runs out.
- Extras such as night-time data, app-only data, rollover and bonus data are not modelled. Enter only the data you can use freely.

## Project structure

```
index.html          Page layout
src/calc.js         All calculations, pure functions with no DOM access
src/plans.js        Nigerian network plans and tariff notes
src/state.js        Saving, loading and share links
src/format.js       Number, money and size formatting
src/export.js       CSV export
src/app.js          UI: rendering, motion, forms and dialogs
src/tour.js         The guided tour
src/analytics.js    Cookieless visit counts (live site only)
sw.js               Service worker for offline use
manifest.webmanifest  PWA manifest
privacy.html        Privacy policy
src/styles.css      Styles
assets/             Logo, app icons, social card, network logos and Plus Jakarta Sans (OFL)
tests/              Unit tests (npm test)
e2e/                Browser tests (npm run test:e2e)
scripts/serve.js    Small local server
```

The calculation logic is kept separate from the UI on purpose, so every number the app shows can be tested on its own.

## Running locally

No build step and no runtime dependencies. You need [Node.js](https://nodejs.org) 20 or newer only for the tests and the local server.

```bash
git clone https://github.com/PrinceJoseph-software/datasabi.git
cd datasabi

# Serve the app (ES modules need a server, not file://)
npm start
# or: python3 -m http.server

# Run the tests
npm ci
npm test                          # unit tests
npx playwright install chromium   # once
npm run test:e2e                  # browser, accessibility and offline tests
```

## Deploying

DataSabi is a static site. On [Vercel](https://vercel.com), import the repository and deploy with the default settings: no framework, no build command, output directory set to the project root. Any static host (GitHub Pages, Netlify, Cloudflare Pages) also works.

To see visitor numbers, turn on **Analytics** in the Vercel project. No package or build step is needed: `src/analytics.js` loads Vercel's script directly.

## Privacy

- No accounts, no cookies, no ads.
- Your bundles and settings are stored in your browser's `localStorage` only. Remove them any time with **Remove my bundles**.
- Share links keep the comparison after the `#`, which browsers never send to a server.
- The deployed site counts anonymous page views with [Vercel Web Analytics](https://vercel.com/docs/analytics) (cookieless). The script only loads on the live site, never on localhost, and not at all when the browser sends Do Not Track or Global Privacy Control. Query strings and `#` fragments are removed before anything is sent (`src/analytics.js`, tested in `tests/analytics.test.js`).
- Full policy: [privacy.html](privacy.html).

## Install and offline use

DataSabi is a Progressive Web App. After one visit it works with no data connection (`sw.js` serves a cached copy when the network is down or slower than 3 seconds, and always prefers the network so a new deploy shows at once). On Android, tap **Install app**. On iPhone, tap Share, then **Add to Home Screen**.

## Contributing

Issues and pull requests are welcome. Start with [CONTRIBUTING.md](CONTRIBUTING.md); the most helpful thing is a [price update](https://github.com/PrinceJoseph-software/datasabi/issues/new?template=price_update.yml) when a plan changes. The pinned issue [Help keep prices current](https://github.com/PrinceJoseph-software/datasabi/issues/4) lists every plan in the app, so you can check one against your network. Ideas that fit the tool:

- Keeping the built-in plan prices up to date (edit `src/plans.js` and `LAST_CHECKED`)
- Support for bundles with bonus or night-time data

Please keep it small, fast and private. Security issues: see [SECURITY.md](SECURITY.md). Maintainer launch notes: [docs/LAUNCH_CHECKLIST.md](docs/LAUNCH_CHECKLIST.md).

## About ByteDrop

ByteDrop is a build-in-public series: people pitch a small tool they wish existed, and one gets built and shipped within 48 hours, free and open source. Follow along on [LinkedIn](https://www.linkedin.com/in/nyobah-joseph-prince-462716311) and [X](https://x.com/PrinceJosephDev).

## Trademarks

MTN, Airtel, Glo and T2 (formerly 9mobile) names and logos belong to their owners. They are used only to identify each network's plans. DataSabi is independent and not affiliated with any network.

## License

[MIT](LICENSE) © 2026 Prince Joseph
