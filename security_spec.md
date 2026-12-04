# Security Specification — ArbAR Firestore Rules

## 1. Data Invariants
1. **Strict Ownership**: Every document under `/users/{userId}` and `/users/{userId}/operations/{operationId}` belongs exclusively to `request.auth.uid == userId`. No cross-user reads, lists, or writes are permitted.
2. **Email Verification Mandate**: Standard reads and writes require `request.auth.token.email_verified == true` (enforced for Google Sign-In).
3. **Immutable Operation Ledger**: Operation records in `/users/{userId}/operations/{operationId}` cannot be updated (`allow update: if false`), preserving audit integrity. Users can create valid records and delete their own records.
4. **Temporal & Volumetric Integrity**: `createdAt` / `updatedAt` must equal `request.time`, all strings enforce explicit `.size()` bounds, and document IDs must match `^[a-zA-Z0-9_\\-]+$` with max length 128.
5. **No Shadow Fields**: `keys().hasAll(...) && keys().hasOnly(...)` blocks unapproved/ghost fields.

## 2. The "Dirty Dozen" Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated Write**: Creating `/users/u1/operations/op1` with `request.auth == null`.
2. **Cross-User Read/List**: User `u2` listing `/users/u1/operations`.
3. **Identity Spoofing on Create**: User `u2` creating `/users/u2/operations/op1` with `userId: "u1"`.
4. **Shadow / Ghost Field Injection**: Creating operation with extra field `isAdmin: true`.
5. **Unverified Email Write**: User with `email_verified: false` attempting write.
6. **Client-Forged Timestamp**: Setting `createdAt` to a past date instead of `request.time`.
7. **Resource Poisoning (Oversized String)**: Setting `ruta` to a 2000-char string (`> 120`).
8. **ID Poisoning**: Document ID containing invalid characters or exceeding 128 chars.
9. **Negative/Zero Capital**: Creating operation with `capitalUsado: -5000` or `0`.
10. **Invalid Type Poisoning**: Sending `gananciaNeta: "99999"` (string instead of number).
11. **Ledger Tampering (Update)**: Attempting to `update` `gananciaNeta` on an existing operation.
12. **PII Blanket Read**: User `u2` calling `get` on `/users/u1`.
