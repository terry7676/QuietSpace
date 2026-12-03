# QuietSpace Firestore Security Specification

## 1. Data Invariants
1. **Owner-Isolated Profiles (`/users/{userId}`)**: Only the verified owner (`request.auth.uid == userId`) can read (`get`), create, update, or delete their profile. No `list` scraping is permitted. `uid` and `createdAt` are immutable; `createdAt` and `updatedAt` must equal `request.time`.
2. **Master-Gated Saved Places (`/users/{userId}/savedPlaces/{placeId}`)**: Requires `exists(/databases/$(database)/documents/users/$(userId))`, owner UID match, verified email, valid `placeId`, bounded string sizes, and `createdAt == request.time`.
3. **Verified Community Check-Ins (`/checkIns/{checkInId}`)**: Requires signed-in user; `list` explicitly enforces `resource.data.visibility == 'public'` (zero `get()`/`exists()` inside `list`). Writes require verified email, `authorId == request.auth.uid`, bounded `tags.size() <= 10`, bounded strings, and `createdAt == request.time`. Only the author may delete their check-in; check-ins are immutable once created.

## 2. Adversarial ("Dirty Dozen") Payloads
1. Unauthenticated read on `/users/uid123` -> `PERMISSION_DENIED`
2. Cross-user `get` on `/users/uid456` by `uid123` -> `PERMISSION_DENIED`
3. Collection-wide `list` on `/users` -> `PERMISSION_DENIED`
4. Shadow field injection (`isAdmin: true`) on `/users/uid123` create/update -> `PERMISSION_DENIED`
5. Spoofed `uid` (`uid: "otherUser"`) inside `/users/uid123` -> `PERMISSION_DENIED`
6. Unverified email (`email_verified: false`) writing to `/users/uid123` or `/checkIns/chk1` -> `PERMISSION_DENIED`
7. Client-forged timestamp (`createdAt` != `request.time`) -> `PERMISSION_DENIED`
8. Oversized string (`name` > 160 chars or `note` > 400 chars) -> `PERMISSION_DENIED`
9. Oversized/malformed document ID (> 128 chars or invalid chars) -> `PERMISSION_DENIED`
10. Orphaned saved place subcollection write when `/users/{userId}` does not exist -> `PERMISSION_DENIED`
11. Unbounded/invalid `tags` array (`tags.size() > 10` or non-string element) on `/checkIns` -> `PERMISSION_DENIED`
12. Deleting another user's check-in (`/checkIns/otherChk` where `authorId != request.auth.uid`) -> `PERMISSION_DENIED`
