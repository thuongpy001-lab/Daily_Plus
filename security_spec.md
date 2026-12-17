# Security Specification — Quản Lý Tài Chính Cá Nhân

## 1. Data Invariants
1. **Default Deny**: All unmatched paths (including `/test/connection`) deny read and write.
2. **Verified Owner Isolation**: Every user document and subcollection document is strictly owned by a single verified Firebase Auth user (`request.auth != null && request.auth.token.email_verified == true && request.auth.uid == userId`). No user can read, list, create, update, or delete another user's records.
3. **No User Directory Listing**: `allow list: if false;` on `/users/{userId}`.
4. **Master Gate on Subcollections**: Every subcollection document requires the parent `/users/{userId}` document to exist and belong to `request.auth.uid` (`get(...).data.ownerId == request.auth.uid`).
5. **Identity Integrity & Immutability**: `ownerId` must equal `userId` (and `request.auth.uid`) on create, and remain unchanged on update. `createdAt` must equal `request.time` on create and remain immutable on update. `updatedAt` must equal `request.time` on create and update.
6. **Strict Schema & No Shadow Fields**: Every create enforces `hasAll` and `hasOnly` of the exact blueprint fields. Every update enforces `affectedKeys().hasOnly(...)` of mutable fields only.
7. **Path & Size Hardening**: Every single-document ID (`get`, `create`, `update`, `delete`) matches `^[a-zA-Z0-9_\-]+$` with length `<= 128`. Every string has explicit `.size()` bounds. Every list has an explicit `.size() <= MAX` bound and checks the first element type when non-empty.
8. **No Base64 Blobs**: `photoUrl` only allows empty string or `https?://` up to 1024 chars. `BudgetSession` omits `images` (stored strictly in local device storage).

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated read** of `/users/alice`.
2. **Unverified email write** (`email_verified: false`) creating `/users/alice`.
3. **Cross-user get** (PII leak): `bob` reading `/users/alice` (contains `email`).
4. **Cross-user list**: `bob` listing `/users/alice/notes`.
5. **Unscoped client list**: `alice` listing `/users/alice/notes` without `where('ownerId', '==', 'alice')` where `resource.data.ownerId != request.auth.uid`.
6. **User collection scrape**: `alice` listing `/users`.
7. **Identity spoofing**: `alice` creating `/users/alice/notes/n1` with `ownerId: "bob"`.
8. **Shadow/ghost field injection**: `alice` creating `/users/alice` with `{ ..., "isAdmin": true }` or updating with `{ "role": "admin" }`.
9. **Immutable field tampering**: `alice` updating `/users/alice/notes/n1` changing `createdAt` or `ownerId`.
10. **Forged client timestamp**: `alice` creating `/users/alice/notes/n1` with a past client timestamp instead of `request.time`.
11. **Value & size poisoning**: `alice` creating `/users/alice/notes/n1` with `content` > 10,000 chars, `checklist` > 200 items, `photoUrl` containing a `data:image/jpeg;base64,...` string, or `id` containing spaces/dots/`>128` chars.
12. **Orphaned subcollection write**: `alice` creating `/users/alice/notes/n1` when parent `/users/alice` does not exist.
