# Before making DataSabi public

Work through this once, top to bottom. Items marked **(done)** are already handled in the repository.

## 1. Privacy of your own details

- [ ] **Commit email addresses become public.** Every commit shows its author's email, and the history so far uses two real addresses. Going forward, use your GitHub "noreply" address:
  1. GitHub → Settings → Emails → tick **Keep my email addresses private**, and copy the `…@users.noreply.github.com` address shown there.
  2. In this repo, run `git config user.email "<that noreply address>"`.
  3. Add the noreply address to your Vercel account too (Vercel → Account Settings → Authentication / Emails), so Vercel still recognises your commits and deploys them.
- [ ] Optional: rewrite the existing history to the noreply address before going public (ask for help; it needs a one-time force push while the repo is still private).
- [x] No secrets, API keys or `.env` files in the code or history **(done: checked)**.

## 2. Make the repository look finished

- [x] README, CONTRIBUTING, Code of Conduct, Security policy, Changelog, issue and pull request templates **(done)**.
- [x] CI runs unit, browser, accessibility and offline tests on every push and pull request **(done)**.
- [ ] On the repo's main page, click the gear next to **About** and set:
  - Description: `Find the Nigerian data plan (MTN, Airtel, Glo, T2) that's really cheapest for how you use data. Free, private, works offline.`
  - Website: `https://datasabi-iota.vercel.app`
  - Topics: `nigeria` `data-plans` `mtn` `airtel` `glo` `pwa` `calculator` `vanilla-js`
- [ ] Rename the repository from `Dataer` to `datasabi` (Settings → General → Repository name). GitHub redirects the old URL, and Vercel follows the rename. Then update the links in `README.md`, `CONTRIBUTING.md`, `privacy.html`, `package.json` and `index.html`.
- [ ] Upload `assets/og.png` as the social preview (Settings → General → Social preview).
- [ ] Optional: the repo is about 29 MB because of the promo video's history. That's fine. If you'd rather keep it lean, attach the video to a GitHub Release instead and link to it.

## 3. Make it public

- [ ] Settings → General → Danger zone → **Change visibility** → Public.

## 4. Straight after, protect `main`

Branch protection on a free plan only works on public repositories, which is why it isn't on yet.

- [ ] Settings → Rules → Rulesets → **New ruleset → Import a ruleset**, and choose `.github/rulesets/protect-main.json`. It:
  - blocks force pushes and deleting `main`,
  - requires a pull request for every change (no approvals needed, since you're the only maintainer),
  - requires the **test** CI check to pass, on an up-to-date branch,
  - keeps history linear.
- [ ] Settings → General → Pull Requests: tick **Automatically delete head branches** and leave only **Allow squash merging**.

From then on, every change goes through a pull request: `git switch -c my-change`, push, open a PR, wait for the green check, merge.

## 5. Turn on GitHub's security features (free for public repos)

- [ ] Settings → Code security: turn on **Private vulnerability reporting**, **Dependabot alerts**, **Dependabot security updates** and **Secret scanning with push protection**.
- [ ] Settings → Actions → General → Workflow permissions: **Read repository contents** (the CI needs nothing more).

## 6. Vercel

- [ ] Production branch is `main`; preview deployments are on for pull requests.
- [ ] Analytics is enabled for the project.
- [ ] Optional: a short custom domain (for example `datasabi.ng`). Update the canonical and `og:` links in `index.html` and `privacy.html` if you add one.

## 7. Content

- [ ] Re-check every plan price and update `LAST_CHECKED` in `src/plans.js` on launch day, then bump `VERSION` in `sw.js`.
- [ ] Network names and logos are used only to identify each network's plans, with a "not affiliated" notice in the footer and README. If a network asks you to remove its logo, swap it for its name.
- [ ] Read the privacy policy once more; have it checked if you start collecting anything new.

## 8. Launch

- [ ] Create a release: Releases → Draft a new release → tag `v3.0.0`, paste the 3.0.0 section of `CHANGELOG.md`, attach the promo video.
- [ ] Open and pin an issue: "Help keep prices current", linking the price update form.
- [ ] Share the live link (the preview card is ready) and the promo.
