# Production registration upload incident — 2 December 2026

## Impact and cause

The registration form's `POST /api/registrations/{event_id}` returned an HTML
`500 Internal Server Error` page from the CT 102 edge Nginx. The matching Nginx
error was `open() "/var/lib/nginx/body/..." failed (13: Permission denied)` while
buffering the multipart body. The worker ran as `www-data`; the body directory was
owned by `nobody:root` with mode `0700`, so the worker could not create the upload
temporary file. The request failed before it reached the FastAPI registration
handler. The browser's blocked Cloudflare analytics beacon was unrelated.

The HAR's request was about 628 KB, below the edge's configured 50 MiB body limit.
The backend's separate attachment limits are 5 MiB per file and 20 MiB total.
CT 102's filesystem had free space and inodes, so this was a directory ownership
problem rather than a capacity problem. The error log contained 33 matching
permission denials; the latest was at 14:21:44 WIB.

## Remediation

The edge now has `/etc/tmpfiles.d/tnl-nginx-body.conf` with this rule:

```text
z /var/lib/nginx/body 0700 www-data www-data -
```

It was applied with `systemd-tmpfiles --create`. The same rule is checked into
[`scripts/deploy/tnl-nginx-body-tmpfiles.conf`](../../scripts/deploy/tnl-nginx-body-tmpfiles.conf);
`scripts/deploy/deploy.ps1` installs and applies it on CT 102, while
`scripts/deploy/health-check.ps1` checks the rule, owner/mode, and worker write
access. This keeps future deployments and reboots aligned with the live fix.

## Verification

- The CT 102 Nginx worker can write to `/var/lib/nginx/body`; its current owner and
  mode are `www-data:www-data:0700`.
- A 32 KiB multipart PDF probe through the public registration endpoint returned
  the expected `422 application/json` for intentionally missing required fields.
  That response confirms the upload passed the edge and reached backend validation;
  because the form was incomplete, it created no registration or consumed a seat.
- No new body-temp permission error appeared after the probe. The public event
  remained open with 2 registrations and 48 of 50 seats available.
- Three isolated backend tests passed, including a successful registration/waitlist
  flow. No dummy registration was created in production.

For current architecture and upload limits, see the
[production section in the root README](../../README.md#registration-file-uploads).
