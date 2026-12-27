# Security Specification — Miel Finanzas

## 1. Data Invariants
1. Every document under `/users/{userId}` and all subcollections (`transactions`, `budgets`, `recurringPayments`, `reconciliations`, `chatMessages`) is strictly private to the verified owner (`request.auth.uid == userId && request.auth.token.email_verified == true`).
2. No subcollection record can exist without an existing parent `/users/{userId}` document (Master Gate via `exists()`).
3. `userId` and `createdAt` are immutable after creation; `createdAt` and `updatedAt` MUST match `request.time`.
4. All document IDs must match `^[a-zA-Z0-9_\-]+$` and be `<= 128` characters.
5. Every string field enforces strict `.size()` bounds; numeric amounts are bounded (`> 0` and `<= 100000000000`); `accounts` array is capped at `<= 15` items with type validation.
6. Reconciliation reports lock terminally once `status == 'completed'`.
7. `allow list` strictly evaluates `resource.data.userId == request.auth.uid`.

## 2. The Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Cross-user read**: Authenticated User B reads `/users/userA/transactions/tx1`.
2. **Unverified email write**: User with `email_verified: false` creates `/users/userA`.
3. **Shadow field injection**: Create transaction with extra ghost field `isAdmin: true`.
4. **Owner spoofing**: User A creates transaction under `/users/userA/transactions/tx1` with `userId: "userB"`.
5. **Orphan subcollection write**: User creates transaction before `/users/{userId}` parent exists.
6. **ID poisoning**: Create transaction with 300-char ID or invalid characters (`tx/../../etc`).
7. **Timestamp forgery**: Create transaction with client-supplied past timestamp instead of `request.time`.
8. **Immutable field tampering**: Update transaction attempting to change `createdAt` or `userId`.
9. **Value poisoning on amount**: Create or update transaction with `amount: -500` or `amount: "1000"`.
10. **Oversized string DoW**: Create chat message with 10,000-char `text` exceeding `2500` limit.
11. **Unbounded array abuse**: Update `/users/userA` with 50 entries in `accounts` or non-string first element.
12. **Terminal state bypass**: Update a `reconciliations` document whose `existing().status == 'completed'`.
