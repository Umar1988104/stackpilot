# Security policy

StackPilot is a static website. It has no server, no accounts and no database, and everything runs in the visitor's browser.

## Reporting a problem
Email the address in `data/site.json` (`contactEmail`) with a description and steps to reproduce. Please do not publish details until we have had a reasonable chance to fix the issue. We will acknowledge reports and credit people who ask for it.

## What is in scope
- Script injection (XSS) through any input, share link or imported file
- Anything that leaks data stored in a visitor's browser
- Wrong or misleading safety information in the catalog

## Built-in protections
- A Content Security Policy limits scripts, styles and connections to this site only
- No third-party scripts, fonts, analytics or trackers
- All text from users or data files is escaped before it is shown
- Imported files are validated and size-limited
- External links open with `noopener noreferrer`

## Hosting notes
GitHub Pages cannot set custom HTTP headers. Turn on **Enforce HTTPS** in the repository's Pages settings. For stronger headers (HSTS preload, frame protection, Permissions-Policy), put a free CDN such as Cloudflare in front of the site.
