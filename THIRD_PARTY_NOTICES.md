# Third-Party Notices

This repository distributes or depends on the following notable open-source third-party components and font assets alongside its standard MIT/Apache-2.0/BSD dependencies.

## Bundled Fonts (Frontend)

- **Geist Variable (`@fontsource-variable/geist`)** — Licensed under the SIL Open Font License, Version 1.1 (`OFL-1.1`).
- **Lora Variable (`@fontsource-variable/lora`)** — Licensed under the SIL Open Font License, Version 1.1 (`OFL-1.1`).
- **JetBrains Mono Variable (`@fontsource-variable/jetbrains-mono`)** — Licensed under the SIL Open Font License, Version 1.1 (`OFL-1.1`).

Copies of bundled `.woff2` font binaries in `frontend/dist/assets/` remain subject to their respective SIL Open Font License 1.1 terms, without Reserved Font Names or endorsement claims.

## PDF Certificate Generation (Backend)

- **`fpdf2`** — Licensed under the GNU Lesser General Public License v3.0 only (`LGPL-3.0-only`). Used as a server-side library dependency for generating downloadable PDF participation certificates (`/api/certificates/{code}/pdf`). Full package distribution and source availability remain upstream via PyPI (`fpdf2`) in compliance with LGPL-3.0-only.
