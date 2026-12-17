# Security Policy

## Supported versions

Security fixes land on `main`; `beta` tracks `main` and receives the
same dependency updates.

| Branch | Support |
| --- | --- |
| main | Supported |
| beta | Supported |

## Reporting a vulnerability

Please do not open a public issue for something you believe is a
security problem.

Use GitHub's private vulnerability reporting for this repository:
Security tab -> "Report a vulnerability". Include what is affected, a
reproduction path, and any impact assessment you can offer. If the
reporter tool is unavailable, contact the maintainer via GitHub.

Reports are triaged as soon as practical. Fixes are developed privately
where feasible, released on `main` (with `beta` synced), and you are
welcome to request credit or a CVE during coordination.

## How this project defends itself

- Dependabot version and security updates across npm, pip, GitHub
  Actions, Docker, and docker-compose; patch/minor bumps auto-merge
  only after required checks pass.
- CodeQL scans Python and JavaScript/TypeScript weekly and on PRs; an
  AI triage workflow classifies new alerts.
- OpenSSF Scorecard runs weekly; results appear in the Security tab.
- The production image enforces `AUTH_SECRET` and `FIELD_ENCRYPTION_KEY`
  at startup and runs as a non-root user.
- MFA (TOTP) secrets are generated with 160-bit entropy
  (`pyotp.random_base32`), above the NIST SP 800-63B minimum.
