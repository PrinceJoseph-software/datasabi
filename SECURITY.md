# Security policy

## Supported versions

Only the live site, <https://datasabi-iota.vercel.app>, and the `main` branch are supported.

## Reporting a vulnerability

**Please don't open a public issue for security problems.**

Report privately through GitHub: open the repository's **Security** tab and choose **Report a vulnerability**. Include:

- what you found and where (file, URL or steps),
- how to reproduce it,
- what an attacker could do with it.

You should get a reply within 7 days. Once a fix is live we'll credit you in the release notes, unless you'd rather stay anonymous.

## What's in scope

DataSabi is a static site with no server code, accounts or database. Useful reports include:

- script injection (for example through a bundle name or a share link),
- weaknesses in the Content Security Policy or other security headers,
- service worker caching that could serve the wrong or stale content,
- anything that sends a user's comparison or settings off their device.
