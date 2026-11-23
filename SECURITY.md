# Security policy

## Reporting a vulnerability

Please do **not** open a public issue for security problems.

Report them privately through GitHub instead:
[Report a vulnerability](https://github.com/dendevel/cartella/security/advisories/new)
(repository tab **Security** → **Report a vulnerability**).

Helpful details:

- what is affected (desktop app, local server, a layout, …) and which version or commit
- steps to reproduce, ideally with a minimal example using invented data
- the impact you expect

You will get an answer as soon as possible. Once a fix is released, the advisory is
published and you are credited unless you prefer otherwise.

## Scope

Cartella runs locally and processes your own files. Areas of particular interest:

- injection into generated LaTeX (`.tex`) from profile or cover-letter fields
- path traversal or unsafe file handling in uploads, attachments and installed layouts
- anything that exposes local files or data to other users or over the network

## Supported versions

Only the latest release receives security fixes.
