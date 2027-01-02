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

## Encrypted release archive verification

The Releases page exposes a **Verify** action for each release. It calls the BFF
`POST /api/admin/ataraxia/assets/{assetId}/releases/{version}/verify`, which is allowed
only for the `publisher` build/admin operator role. The console never receives the
archive key or extracted entry content; it shows a summary with cache hit, verify count,
both digests, sizes, entry count, and expanded bytes.

Server configuration:

| Variable | Purpose |
| --- | --- |
| `ATARAXIA_ARCHIVE_ORIGIN` | Exact HTTPS origin allowlist for the archive host, e.g. `https://ataraxia-delivery.dani-zakaria.workers.dev`. Required for verification; missing returns `503 LIVE_NOT_CONFIGURED`. |
| `ATARAXIA_ARCHIVE_CACHE_DIR` | Owner-only ciphertext cache directory (default `server/data/ataraxia-archive-cache`, created `0700`, files `0600` and written atomically). |

On each open the BFF validates the Gateway delivery manifest
(`format: ataraxia-zip-v1`, identity, release digest, encrypted size formula, trusted
archive URL), reuses or fetches the encrypted ciphertext once per digest (rejecting
redirects and never sending admin credentials to the archive origin), rechecks the
ciphertext digest and length, requests a fresh scoped unlock key with
`Cache-Control: no-store`, decrypts 1 MiB AES-256-GCM frames, verifies the plaintext ZIP
digest, and decompresses entries in memory with path traversal, duplicate, symlink,
entry count, per-entry size, expanded-size, and compression-ratio limits. Keys, headers,
entry contents, and entry names are never logged or returned. If the Gateway delivery
contract is not available or cannot be verified, the action fails safely and can be
disabled by not configuring `ATARAXIA_ARCHIVE_ORIGIN`.

Run type checking, Vitest, lint and the production build before packaging.
