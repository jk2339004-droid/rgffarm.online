# Security Spec — RGF Cloud Backup Vault

## Data Invariants
1. Every document in `/cloudMembers`, `/cloudRequests`, and `/cloudBackups` contains PII or financial records and MUST ONLY be readable/writable by a verified administrator (`request.auth.token.email_verified == true` AND matching the bootstrapped admin email `jk2339004@gmail.com` or existing `/admins/{uid}` record).
2. Plaintext or hashed passwords are NEVER stored in Firestore.
3. All document IDs must pass `isValidId(id)` (`^[a-zA-Z0-9_\-]+$`, `size() <= 128`).
4. Every string field enforces strict `.size()` bounds; every write enforces `hasAll` and `hasOnly` allowlists to block shadow fields.
5. `createdAt` is immutable and validated against `request.time` on create; `updatedAt` is validated against `request.time` on create and update.

## Dirty Dozen Payloads (All Must Return PERMISSION_DENIED)
1. Unauthenticated `get` on `/cloudMembers/RGF-5647`
2. Unauthenticated `list` on `/cloudMembers`
3. Signed-in non-admin `list` on `/cloudMembers`
4. Spoofed admin email with `email_verified: false` writing `/cloudMembers/RGF-5647`
5. Admin create with extra shadow field `{ ..., isSuperAdmin: true }`
6. Admin create with poisoned ID `/cloudMembers/bad$$id!`
7. Admin create with `fullName` > 120 chars
8. Admin create with wrong type `walletBalance: "100"`
9. Admin create with client-forged `createdAt` (not `request.time`)
10. Admin update changing immutable `createdAt` or `ownerUid`
11. Admin create with negative `amount: -50` on `/cloudRequests/REQ-1`
12. Non-admin creating self-elevated `/admins/{uid}` document
