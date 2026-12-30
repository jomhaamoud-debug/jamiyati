# Jamiyati Firestore Security Specification

## Data Invariants
1. Every document write requires a verified Google-authenticated user (`request.auth != null && request.auth.token.email_verified == true`).
2. User profiles (`/users/{userId}`) contain PII and are strictly readable and writable only by the owner (`userId == request.auth.uid`) or verified admin (`jummhaamoudshraqi@gmail.com` with `email_verified == true`).
3. Self-assigned roles are blocked: client-created user profiles must set `role == 'member'`.
4. Circles (`/groups/{groupId}`) restrict `get` and `list` strictly to `ownerId == request.auth.uid`, users in `memberUids`, or verified admin.
5. Subcollections (`members`, `receipts`, `messages`) enforce the Master Gate by fetching parent `/groups/{groupId}` to ensure membership revocation immediately blocks access.
6. Invite codes (`/inviteCodes/{code}`) forbid `list` queries to prevent enumeration; only exact `get` lookups are permitted for verified users.
7. Timestamps (`createdAt`, `updatedAt`) must match `request.time`; `ownerId` and `createdAt` are immutable.
8. Receipts never store base64 images inside Firestore documents; only compact metadata is synced.

## Dirty Dozen Adversarial Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated read of `/groups/{groupId}`.
2. Unverified email spoof trying to claim admin access (`email == 'jummhaamoudshraqi@gmail.com'`, `email_verified == false`).
3. Creating `/users/{uid}` with `role: 'admin'`.
4. Updating `/users/{uid}` to add shadow field `isPro: true`.
5. Listing `/inviteCodes` to scrape secret group invite codes.
6. Listing `/groups` without membership filter.
7. Creating a group with `ownerId` set to another user's UID.
8. Creating a receipt with a 500 KB `note` or `imageDataUrl` shadow field.
9. Member updating another member's receipt `status` to `'confirmed'`.
10. Injecting a 500-character poisoned document ID on `/groups/{id}`.
11. Spoofing `createdAt` to a fake past timestamp instead of `request.time`.
12. Non-member reading `/groups/{groupId}/messages` directly by path.
