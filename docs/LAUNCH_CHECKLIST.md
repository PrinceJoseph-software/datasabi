# Launch checklist

DataSabi is public at <https://github.com/PrinceJoseph-software/datasabi> and live at <https://datasabi-iota.vercel.app>. This records what was set up for launch and what is still open.

Last reviewed: 11 December 2026.

## 1. Privacy of your own details

- [x] Commits use the GitHub noreply address (`git config user.email "190034937+PrinceJoseph-software@users.noreply.github.com"`).
- [ ] Vercel lists the noreply address as **Unverified**. GitHub noreply addresses can't receive mail, so the verification email never arrives. If Vercel stops deploying commits, link your GitHub login under Vercel → Account Settings → Authentication instead.
- [x] No secrets, API keys or `.env` files in the code or history (checked).
- Note: older commits still show the earlier addresses. Rewriting them now would need a force push to the protected `main`, so it is left as is.

## 2. Repository

- [x] README, CONTRIBUTING, Code of Conduct, Security policy, Changelog, issue and pull request templates.
- [x] CI runs unit, browser, accessibility and offline tests on every push and pull request.
- [x] About: description, website and topics.
- [x] Renamed from `Dataer` to `datasabi`, with links updated in `README.md`, `CONTRIBUTING.md`, `privacy.html`, `package.json`, `index.html` and the issue template config.
- [ ] Upload `assets/og.png` as the social preview (Settings → General → Social preview).

## 3. Public, and `main` protected

- [x] Visibility: public.
- [x] Ruleset **Protect main** is active (imported from `.github/rulesets/protect-main.json`).
- [x] Pull requests: squash merging only, head branches deleted automatically.

From now on every change goes through a pull request: `git switch -c my-change`, push, open a PR, wait for the green **test** check, then merge.

## 4. GitHub security features

- [x] Private vulnerability reporting, Dependabot security updates, secret scanning with push protection.
- [ ] Settings → Actions → General → Workflow permissions: **Read repository contents** (couldn't be checked from here).
- [ ] Merge or close the three open Dependabot pull requests (#1–#3) once their checks are green.

## 5. Vercel

- [ ] Production branch is `main`; preview deployments are on for pull requests.
- [ ] Analytics is enabled for the project.
- [ ] Optional: a short custom domain (for example `datasabi.ng`). Update the canonical and `og:` links in `index.html` and `privacy.html` if you add one.

## 6. Content

- [x] Prices checked and `LAST_CHECKED` set to 11 December 2026.
- [ ] Re-check prices regularly (monthly is a good rhythm), then update `LAST_CHECKED` in `src/plans.js` and bump `VERSION` in `sw.js`.
- [x] Network names and logos are used only to identify plans, with a "not affiliated" notice in the footer and README.

## 7. Launch

- [x] Release [v3.0.0](https://github.com/PrinceJoseph-software/datasabi/releases/tag/v3.0.0).
- [ ] Attach `docs/demo/datasabi-promo.mp4` to the v3.0.0 release (Edit release → drag the file in).
- [x] Issue [#4 Help keep prices current](https://github.com/PrinceJoseph-software/datasabi/issues/4) opened, labelled `prices`, `help wanted` and `good first issue`.
- [ ] **Pin issue #4**: open it, then choose **Pin issue** in the right sidebar.
- [ ] Share the live link (the preview card is ready) and the promo.
