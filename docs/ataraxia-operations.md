# Ataraxia operations

Use the Ataraxia menu with the existing authenticated operator account.
The BFF forwards authorized requests to Gateway. It does not store R2
credentials, expose object keys or sign object links. Restrict role assignment
to the server. Unassigned actors have no write authority.

| Role | Scope |
| --- | --- |
| readonly | Browse catalog, releases and revisions |
| publisher | Manage assets, offers, previews, builds and publication |
| support | Review a customer library and revoke a session by reference |
| audit | Inspect audit entries and daily analytics |

Use a thumbnail if the optimized public preview is missing. Raw GLB uploads
require a glTF 2 header and a JSON first chunk. Preview images are limited to
4,000,000 bytes and models to 6,000,000 bytes. The compressed archive limit is
128 MiB. A successful development build still requires rights clearance and
staging verification. Missing telemetry is displayed separately from zero
activity.

Run type checking, Vitest, lint and the production build before packaging.
