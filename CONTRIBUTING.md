# Contributing to DataSabi

Thanks for helping Nigerians stop overpaying for data. Contributions of every size are welcome, and the most useful one is often the smallest: **telling us a price is out of date.**

## Ways to help

| You want to… | Do this |
| --- | --- |
| Check prices against your network | Pick any plan in the pinned issue [Help keep prices current](https://github.com/PrinceJoseph-software/datasabi/issues/4) and comment "confirmed" or "changed". |
| Report a wrong or old price | Open a [price update](https://github.com/PrinceJoseph-software/datasabi/issues/new?template=price_update.yml) issue. Include where you saw the price (USSD menu, app, network website) and the date. |
| Report a bug | Open a [bug report](https://github.com/PrinceJoseph-software/datasabi/issues/new?template=bug_report.yml) with your phone or browser and the steps to reproduce. |
| Suggest an idea | Open a [feature request](https://github.com/PrinceJoseph-software/datasabi/issues/new?template=feature_request.yml). Say what problem it solves for someone buying data. |
| Fix something yourself | Read on, then open a pull request. |

## Ground rules

DataSabi stays **small, fast and private**. Before you build something, check it keeps these promises:

- **No build step and no runtime dependencies.** Plain HTML, CSS and JavaScript modules.
- **No accounts, cookies, ads or third-party scripts.** The only outside script is Vercel's cookieless page counter, and only on the live site (see [privacy.html](privacy.html)).
- **Works offline and on cheap phones.** Test at 320 px wide and on a slow connection.
- **Every number is tested.** Calculations live in `src/calc.js` as pure functions with unit tests.
- **Accessible.** Keyboard, screen reader and reduced motion all work; axe runs in CI.

## Set up

You need [Node.js](https://nodejs.org) 20 or newer.

```bash
git clone https://github.com/PrinceJoseph-software/datasabi.git
cd datasabi
npm ci
npx playwright install chromium   # once, for the browser tests
npm start                         # http://localhost:3000
```

## Check your change

```bash
npm test            # unit tests (fast)
npm run test:e2e    # browser tests: flows, accessibility, offline, privacy
```

Both run on every pull request, and a pull request can only merge when they pass.

## Updating plan prices

1. Edit the plan in `src/plans.js` (price in naira, size in GB, validity in days).
2. Update `LAST_CHECKED` at the top of the file to today's date.
3. Mention your source in the pull request.
4. Bump `VERSION` in `sw.js` so installed apps pick up the change.

## Pull requests

- Branch from `main` and keep each pull request to one change.
- Write commit messages in the imperative: "Add Airtel 10GB plan", not "Added…".
- Update the README or privacy policy if your change affects what they say.
- Include a screenshot for visual changes, on mobile and desktop.
- Fill in the pull request template; it is a checklist, not paperwork.

## Code style

Two-space indentation, single quotes, semicolons, and small functions with a comment where the *why* isn't obvious. The `.editorconfig` file sets up most editors for you. Match the code around you.

## Conduct

Be kind and assume good intent. Everyone taking part agrees to the [Code of Conduct](CODE_OF_CONDUCT.md).

## License

By contributing, you agree your work is released under the [MIT License](LICENSE).
