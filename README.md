# Dataer

**Which data bundle is actually the best deal?**

Dataer compares mobile data bundles by what you really pay: per GB, per day, and for a whole month of *your* usage. The biggest bundle isn't always the cheapest one. Sometimes the data expires before you can use it. Sometimes a "cheap" bundle runs out in four days and you end up buying it eight times.

Free, no sign-up, and it runs entirely in your browser.

Built in public as **ByteDrop Episode 1**.

<p align="center">
  <img src="docs/screenshot.png" alt="Dataer ranking four example bundles by 30-day cost" width="360">
</p>

---

## Features

- **Compare any bundles.** Enter the price, data size (MB or GB) and validity for as many bundles as you like.
- **Price per GB, per day, and data per day** for every bundle.
- **Monthly cost for your usage.** Add how much data you use per day, and Dataer works out what each bundle costs over 30 days, including buying it again whenever it runs out.
- **Warnings that matter.** It tells you when the data will run out before the validity ends, and how much data expires unused each time.
- **Private by design.** No accounts, no analytics, no server. Your bundles are saved only in your own browser.
- **Works on any phone.** Mobile-first layout, no install needed.

## How it works

Dataer answers two questions.

### 1. Which bundle gives me the most data for my money?

Without your daily usage, bundles are ranked by **price per GB**:

```
cost per GB  = price ÷ data (GB)
cost per day = price ÷ validity (days)
```

Sizes in MB are converted using **1 GB = 1,024 MB**.

### 2. Which bundle is cheapest for how *I* actually use data?

Price per GB alone can mislead. A 25 GB monthly bundle is cheap per GB, but if you only use 300 MB a day, much of it will expire.

When you enter your daily usage, Dataer simulates **30 days** with each bundle:

1. **How long does one purchase last?** A bundle ends at whichever comes first:
   - the validity runs out, or
   - the data runs out (`data ÷ daily use`).
2. **How many times do you buy it in 30 days?** `purchases = ⌈30 ÷ days it lasts⌉`
3. **What does that cost?** `total = purchases × price`
4. **What is wasted?** If the validity ends first, the leftover data (`data − daily use × validity`) expires unused.

Bundles are then ranked by **total 30-day cost**, cheapest first. Ties are broken by price per GB.

**Example:** at 800 MB a day, a 10 GB / 30-day bundle runs out after about 12.8 days, so you'd buy it 3 times in a month. A 25 GB / 30-day bundle lasts the full month with data left over. The bigger bundle wins, even though it costs more upfront.

### Assumptions

- You use roughly the same amount of data every day.
- You buy the same bundle again as soon as the last one runs out.
- Extras such as night-time data, app-only data, rollover and bonus data are not modelled. Enter only the data you can use freely.

## Project structure

```
index.html          Page layout
src/calc.js         All calculations, pure functions with no DOM access
src/app.js          UI: form handling, rendering, saving to localStorage
src/styles.css      Styles
tests/calc.test.js  Unit tests for the calculations
```

The calculation logic is kept separate from the UI on purpose, so every number the app shows can be tested on its own.

## Running locally

No build step and no dependencies. You need [Node.js](https://nodejs.org) 18 or newer only for the tests and the local server.

```bash
git clone https://github.com/PrinceJoseph-software/Dataer.git
cd Dataer

# Serve the app (ES modules need a server, not file://)
npm start
# or: python3 -m http.server

# Run the tests
npm test
```

## Deploying

Dataer is a static site. On [Vercel](https://vercel.com), import the repository and deploy with the default settings: no framework, no build command, output directory set to the project root. Any static host (GitHub Pages, Netlify, Cloudflare Pages) also works.

## Privacy

- No accounts and no sign-up.
- No analytics, cookies or third-party scripts.
- Nothing is sent to a server. Your bundles and daily usage are stored in your browser's `localStorage` on your device only. Clear them any time with **Clear all**.

## Contributing

Issues and pull requests are welcome. Ideas that fit the tool:

- Sharing a comparison by link
- Support for bundles with bonus or night-time data
- Different comparison periods (7, 14 or 30 days)

Please keep it small, fast and free of tracking.

## About ByteDrop

ByteDrop is a build-in-public series: people pitch a small tool they wish existed, and one gets built and shipped within 48 hours, free and open source. Follow along on [LinkedIn](https://www.linkedin.com/in/nyobah-joseph-prince-462716311) and [X](https://x.com/PrinceJosephDev).

## License

[MIT](LICENSE) © 2026 Prince Joseph
