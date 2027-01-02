---
plan: encrypted-zip-delivery
prompt: direct user message
status: implemented
created: 2027-01-01
updated: 2027-01-01
branch: feat/ataraxia-avatar-delivery
owner: Codex
---

# Encrypted ZIP delivery

## 1. Source prompt (verbatim)

> I want all model sprite got zip and encrypted while the validator are the hash. The app and backoffice will hold the zip that provided by the cloudflare and the password need to request from gateway. the zip download from app and backoffice will do once and validate the hash. Right hash provided by the manifest file. The local-cached file of zip model will kept and unzip each time opening the app. The unzip files will clean after the app destroyed or close then the same mechanism of unzip viceversa.

## 2. Goal and non-goals

Open a release from an encrypted cache. Keep secrets inside the server boundary.

## 3. Current state

server/src/routes/ataraxia.ts and the releases page already expose release metadata and operator roles. Neither opens the archive.

## 4. Decisions and assumptions

Opening a release starts an operator session for that pack. The BFF owns the encrypted cache. Unpacked entries live only during the request.

## 5. Implementation plan

1. Validate the delivery contract in the BFF.
2. Authenticate the operator, fetch the manifest, validate or refresh the cached object and request a scoped key.
3. Verify and unzip in memory. Return a safe summary through a releases action.
4. Test authorization, caching and tamper refusal.

## 6. Contract and data impact

Encrypted ZIP delivery v1. A trusted HTTPS Gateway responds to GET {prefix}/assets/{assetId}/releases/{version}/delivery with flat JSON { "format":"ataraxia-zip-v1","assetId":string,"contentVersion":positive int,"zipSha256":64 lowercase hex matching existing release.sha256,"zipBytes":plaintext zip length 1..134217728,"sha256":64 lowercase hex SHA256 of whole encrypted file matching filename,"bytes":encrypted size exactly zipBytes + 28*ceil(zipBytes/1048576),"url":"https://{cloudflare host}/{sha256}.zip.enc" }. POST same /delivery/unlock (no body needed) JSON { "sha256":same ciphertext digest, "key":standard padded base64 of a random-looking 32-byte per-archive password/key }. No secret in manifest. Prefix /v1/store for Android (X-App-Client-Key, Authorization Bearer, X-App-Version-Code, X-Ataraxia-Session), /internal/admin/ataraxia for backoffice (existing admin headers). Encrypted file comprises sequential 1MiB ZIP chunks (final may be smaller), each frame nonce 12 bytes then AES-256-GCM ciphertext then tag 16 bytes. UTF8 AAD literal ataraxia-zip-v1:<zipSha256>:<zero-based decimal chunk index>:<decimal plaintext chunk byte count>. No additional headers, no padding. Verify encrypted SHA256 and length before decrypting, then plaintext zipBytes/zipSha256 before consuming ZIP. Reject redirects, never send auth headers to Cloudflare. Cache by ciphertext hash, atomically, one fetch per valid file. Request key on each open with no-store. No passwords, original files or bearer/header logs.

## 7. Risks and mitigations

Reject invalid paths, lengths, digests, redirects and untrusted origins. Never return keys or extracted content.

## 8. Verification plan

Run Vitest, typecheck, lint and plans check.

## 9. Docs and skills to update

Document the server configuration and action for operators.

## 10. Rollout and rollback

Publish encrypted objects and configure the Gateway first. Disable the operator action if delivery cannot be verified.

## 11. Acceptance checklist (mapped to the prompt)

- [x] One ciphertext fetch per valid hash.
- [x] Fresh Gateway unlock, ZIP verification and memory-only extraction per open.
- [x] Authenticated operator receives a summary without secrets.

## 12. Progress log

Planned before implementation from the direct user request.

- Implemented BFF delivery/verify workflow: shared delivery/verify schemas
  (`shared/admin-api/ataraxia.ts`), archive cache/fetch/decrypt/ZIP inspection
  (`server/src/lib/ataraxia-delivery.ts`, using `yauzl`), route
  `POST /api/admin/ataraxia/assets/:assetId/releases/:version/verify` in
  `server/src/routes/ataraxia.ts` (publisher role), config
  `ATARAXIA_ARCHIVE_ORIGIN` / `ATARAXIA_ARCHIVE_CACHE_DIR`, and frontend Verify action in
  the Releases page, API and mutation.
- Added focused tests `server/src/ataraxia-delivery.test.ts` (fetch/cache/unlock,
  multi-chunk, coalescing, tamper/redirect/untrusted-origin/contract/traversal/symlink/
  expanded-limit refusals, no key leakage) and
  `server/src/ataraxia-delivery-roles.test.ts` (publisher-only authorization).
- Updated `docs/06-api-integration.md`, `docs/ataraxia-operations.md`, and `.env.example`.
- Verified typecheck, targeted Vitest suites, lint, and plans check locally.
- Verified the four reviewed Cloudflare objects through the BFF library using local Gateway key derivation. Each second open reused ciphertext and requested a fresh key. Live Gateway and BFF deployment remain pending.

## 13. References

See docs/06-api-integration.md and docs/requirements/NFR-009-privacy-and-data-minimization.md.
