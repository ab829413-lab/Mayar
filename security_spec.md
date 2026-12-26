# Security Specification — Mi'yar Optional Cloud Sync

## Data Invariants
1. Every document under `/users/{userId}` and its subcollections (`/indicators`, `/evidences`) is strictly private to the authenticated, email-verified owner (`request.auth.uid == userId && request.auth.token.email_verified == true`).
2. `ownerId` and `createdAt` are immutable after creation; `createdAt` and `updatedAt` must equal `request.time`.
3. No email addresses, phone numbers, or national IDs are stored in `/users/{userId}` documents (PII isolation).
4. Indicator and evidence writes require parent profile existence (`existsAfter(/databases/$(database)/documents/users/$(userId))`).
5. Every string, list, and integer field is strictly type-checked and size-bounded; unexpected shadow fields are rejected via `hasOnly()`.
6. No listing of `/users` is permitted (`allow list: if false`). Subcollection `list` explicitly enforces `resource.data.ownerId == request.auth.uid`.

## Relationship Mapping
- Master Source of Truth: `/users/{userId}` (owner = `userId`).
- Subcollections: `/users/{userId}/indicators/{indicatorKey}` and `/users/{userId}/evidences/{evidenceId}` derive access from `userId == request.auth.uid` and require parent profile existence via `existsAfter()`.

## The "Dirty Dozen" Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated read** of `/users/alice`.
2. **Cross-user get**: Bob tries to read `/users/alice/evidences/ev1`.
3. **Cross-user list**: Bob lists `/users/alice/evidences`.
4. **Users collection scraping**: Signed-in user runs `list` on `/users`.
5. **Unverified email write**: User with `email_verified: false` attempts to create `/users/{uid}`.
6. **Identity spoofing**: Bob attempts to create `/users/bob` with `ownerId: "alice"`.
7. **Shadow field injection**: Alice creates `/users/alice` with extra ghost field `isAdmin: true`.
8. **Immutable field mutation**: Alice updates `/users/alice/evidences/ev1` changing `ownerId` or `createdAt`.
9. **Client timestamp forgery**: Alice writes `updatedAt: "2020-01-01T00:00:00Z"` instead of `request.time`.
10. **ID poisoning**: Alice creates `/users/alice/evidences/` with a 200-char or symbol-filled document ID (`bad.id/..`).
11. **Value poisoning / size bomb**: Alice writes a 5,000-char `reflection` or `experience: 9` on an evidence doc.
12. **Checklist array poisoning**: Alice writes `checklistDone: ["od-1", "od-2", ..., "fake-id"]` exceeding 6 allowed checklist IDs.
