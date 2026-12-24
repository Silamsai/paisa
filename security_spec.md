# Security Specification — PaiseFlow

## 1. Master Source of Truth & Data Invariants
- All user data is strictly isolated under `/users/{userId}` with no cross-user sharing or public reads.
- Every document under `/users/{userId}`, `/users/{userId}/contacts/{contactId}`, and `/users/{userId}/transactions/{transactionId}` requires `ownerId == request.auth.uid == userId`.
- All write operations require `request.auth != null && request.auth.token.email_verified == true`.
- `ownerId` and `createdAt` are immutable after document creation.
- `createdAt` on create and `updatedAt` on create/update must equal `request.time`.
- Every string field has strict `.size()` bounds and format regex guards synced with `firebase-blueprint.json`.
- Transaction `amount` must be strictly `> 0` and `<= 100000000`.
- Settled/completed transactions can be edited for metadata (title, payeeName, payeeUpiId, category, paymentMethod, upiRef, date, notes) OR pending transactions can transition `pending -> completed` via explicit named update actions (`settle` / `edit`).
- `users` collection does NOT allow `list` queries (prevents email/PII enumeration).
- Document ID path variables on single-document ops (`get`, `create`, `update`, `delete`) must satisfy `isValidId(id)`.

## 2. Dirty Dozen Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated read**: `GET /users/alice/transactions/t1` with `auth: null`.
2. **Cross-user list**: `LIST /users/alice/transactions` with `auth.uid: "bob"`.
3. **Unverified email write**: `CREATE /users/alice/transactions/t1` with `email_verified: false`.
4. **Owner spoofing**: `CREATE /users/alice/contacts/c1` with `ownerId: "bob"` while signed in as `alice`.
5. **Shadow field injection**: `CREATE /users/alice/transactions/t1` with extra key `"isAdmin": true`.
6. **Immutable ownerId hijack**: `UPDATE /users/alice/transactions/t1` changing `ownerId` from `"alice"` to `"bob"`.
7. **Forged timestamp**: `CREATE /users/alice/transactions/t1` with client-supplied `createdAt` != `request.time`.
8. **Negative or zero amount**: `CREATE /users/alice/transactions/t1` with `amount: -500` or `amount: 0`.
9. **Malformed UPI ID**: `CREATE /users/alice/contacts/c1` with `upiId: "javascript:alert(1)"`.
10. **Oversized notes DoW**: `CREATE /users/alice/transactions/t1` with `notes` string length > 400 chars.
11. **ID Poisoning**: `CREATE /users/alice/transactions/bad$id/extra` or 200-char doc ID.
12. **PII enumeration**: `LIST /users` by any authenticated user.
