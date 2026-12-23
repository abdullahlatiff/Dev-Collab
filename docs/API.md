# Dev-Collab REST API

The base URL is `/api`. All bodies are JSON unless the endpoint is marked **multipart**. Authentication uses the `dc_token` httpOnly cookie, which login and register set.

Key to the **Auth** column:

- **—** public
- **user** must be logged in
- **owner** must own the project
- **member** must be on the project team
- **admin** admins only

Errors come back as `{ "message": "...", "details": [{ "field", "message" }] }`. The `details` array is only included for validation errors.

## Health and files

| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/health` | — | `{ ok, ai: "gemini" \| "mock" }` |
| GET | `/images/:id` | — | Avatars, covers and post images from GridFS (cached 7 days) |

## Auth

| Method | Path | Auth | Body / notes |
|---|---|---|---|
| POST | `/auth/register` | — | `name, username, email, password, kind`. Logs you in |
| POST | `/auth/login` | — | `login` (email or username), `password`, `remember`. 5 failed tries per 15 min |
| POST | `/auth/logout` | — | Clears the cookie |
| GET | `/auth/me` | user | Current user + `completeness { percent, tips[] }` |
| PATCH | `/auth/password` | user | `currentPassword, newPassword`. Logs out other devices |
| DELETE | `/auth/account` | user | `password, confirm: "DELETE"` |

## Users and profiles

| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/users` | — | `?q, kind, skill, available=true, page` |
| GET | `/users/suggested` | user | People who share your skills and whom you don't follow yet |
| PATCH | `/users/me` | user | Profile fields: headline, bio, skills, experience[], links, availability… |
| POST | `/users/me/avatar` | user | **multipart** `avatar` (image, max 5 MB) |
| DELETE | `/users/me/avatar` | user | |
| POST | `/users/me/cover` | user | **multipart** `cover` (image, max 5 MB), the profile banner |
| DELETE | `/users/me/cover` | user | |
| GET | `/users/:username` | — | Profile + public projects + `isFollowing` |
| POST / DELETE | `/users/:id/follow` | user | Follow / unfollow |
| GET | `/users/:id/followers`, `/users/:id/following` | — | Paginated |

## Projects

| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/projects/mine?tab=` | user | `published`, `drafts`, `collaborating`, `purchased`, `trash` |
| POST | `/projects/ai/coach` | user | `notes, status?, category?` → suggested title, summary, description, tags, techStack, priceRange |
| POST | `/projects` | user | Creates a **draft** |
| GET | `/projects/:id` | — | Project + `access { isOwner, isMember, canDownload, boughtCopy, pendingRequestId }`. File names are shown as locked if you can't download. Buyers of a copy can still open a deleted project |
| PATCH | `/projects/:id` | owner | Autosave target. Any project field, including `sale { mode, price, keepSeller }` |
| POST | `/projects/:id/publish` | owner | Needs a title, a summary (10+ chars) and a description (30+ chars) |
| POST | `/projects/:id/duplicate` | owner | Copies the text into a new draft |
| DELETE | `/projects/:id` | owner | Soft delete (trash). Blocked if a copy was sold in the last 7 days |
| POST | `/projects/:id/restore` | owner | Undo / restore from the trash. Projects removed by an admin can only be restored by an admin |
| DELETE | `/projects/:id/permanent` | owner | Only for projects already in the trash |
| POST | `/projects/:id/cover` | owner | **multipart** `cover` |
| POST | `/projects/:id/images` | owner | **multipart** `images[]`, max 8 in total |
| DELETE | `/projects/:id/images/:fileId` | owner | |
| POST | `/projects/:id/files` | owner | **multipart** `files[]`, 25 MB each, max 10 |
| DELETE | `/projects/:id/files/:fileId` | owner | Blocked once copies have been sold |
| GET | `/projects/:id/files/:fileId` | owner, member, buyer, admin | Download stream |
| POST | `/projects/:id/ai/revival` | owner | Generates and saves the AI Revival Plan |
| GET | `/projects/:id/history` | — | Ownership history |

## Browse and AI

| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/browse/projects` | — | `?q, category, status=a,b, tech=a,b, openToCollab, forSale, saleMode, minPrice, maxPrice, sort, page, limit`. `sort` is one of new, trending, popular, updated, price-asc, price-desc |
| GET | `/browse/trending` | — | Top 6 by the time-decay score |
| GET | `/browse/suggest?q=` | — | Search-as-you-type suggestions: project titles + tech |
| GET | `/browse/meta` | — | Categories, statuses, top 20 tech |
| GET | `/browse/recommended` | user | AI-ranked projects with a short reason for each |
| POST | `/browse/assistant` | user | `messages: [{ role, text }]` → `{ reply, projects[] }` |

## Collaboration

| Method | Path | Auth | Notes |
|---|---|---|---|
| POST | `/collab/requests` | user | `projectId, role, message`. Asks to join a project |
| POST | `/collab/invites` | owner | `projectId, userId, role, message` |
| GET | `/collab/requests?box=incoming\|outgoing` | user | |
| PATCH | `/collab/requests/:id` | user | `action`: `accept` / `reject` (receiver) or `cancel` (sender) |
| DELETE | `/collab/projects/:id/members/:userId` | owner or self | Remove a member, or leave the team |
| GET | `/collab/projects/:id/match` | owner | AI Collaborator Match: `[{ user, score, reason, pending }]` |

## Marketplace (simulated)

| Method | Path | Auth | Notes |
|---|---|---|---|
| POST | `/market/checkout` | user | `projectId, card { name, number, expiry "MM/YY", cvc }`. The card must pass the Luhn check |
| GET | `/market/orders?as=buyer\|seller` | user | Orders + `summary { count, total, refunded }` + `canRefund` |
| POST | `/market/orders/:id/refund` | buyer | Within 7 days. A transfer refund returns the project to the seller |

## Feed

| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/feed` | — | `?tab=for-you\|following\|saved, tag, author, cursor`. Cursor pagination (10 per page) |
| GET | `/feed/trending-tags` | — | Last 14 days |
| GET | `/feed/posts/:id` | — | |
| POST | `/feed/posts` | user | **multipart**: `text`, `projectId?`, `images[]` (max 4, 5 MB each), `files[]` (max 3, 10 MB each). `#tags` are picked up from the text |
| GET | `/feed/posts/:id/files/:fileId` | — | Downloads a file attached to a post |
| PATCH / DELETE | `/feed/posts/:id` | author (admins can also delete) | |
| POST / DELETE | `/feed/posts/:id/like` | user | Returns the new `likesCount` |
| POST / DELETE | `/feed/posts/:id/bookmark` | user | |
| GET / POST | `/feed/posts/:id/comments` | — / user | |
| DELETE | `/feed/comments/:id` | comment author, post author or admin | |

## Messaging

| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/chat/conversations` | user | List with `unread` count per conversation |
| GET | `/chat/unread` | user | Total unread messages |
| POST | `/chat/conversations/direct` | user | `userId`. Finds or creates the DM |
| POST | `/chat/conversations/group` | user | `title, memberIds[]` (max 25 members) |
| PATCH | `/chat/conversations/:id` | group creator | `title?, addMembers?, removeMember?` |
| POST | `/chat/conversations/:id/leave` | member | Not allowed for project chats |
| GET | `/chat/conversations/:id` | member | |
| GET | `/chat/conversations/:id/messages` | member | `?after=<id>` for polling, `?before=<id>` for older messages. Marks the chat as read |
| POST | `/chat/conversations/:id/messages` | member | `text`, or **multipart** with `text?` and `files[]` (max 4, 10 MB each) |
| GET | `/chat/conversations/:id/files/:fileId` | member | Images open inline, `?download=1` saves them |

## Notifications and reports

| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/notifications` | user | `?unread=true, page` |
| GET | `/notifications/badges` | user | `{ notifications, requests, messages, reports }`. Polled every 15 s |
| PATCH | `/notifications/:id/read` | user | |
| POST | `/notifications/read-all` | user | |
| DELETE | `/notifications/:id` | user | |
| POST | `/reports` | user | `targetType (user\|project\|post\|comment), targetId, reason, details` |

## Workspace

| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/workspace/:projectId` | member | Project summary, task stats, team chat id, next meeting |
| GET | `/workspace/:projectId/tasks` | member | `?mine=true` |
| POST | `/workspace/:projectId/tasks` | member | `title, description, status, priority, label, assignee, dueDate` |
| PATCH / DELETE | `/workspace/:projectId/tasks/:taskId` | member | |
| POST | `/workspace/:projectId/tasks/reorder` | member | `status, ids[]`: the new order of one column (drag and drop) |
| GET | `/workspace/:projectId/meetings` | member | `{ upcoming[], past[] }` |
| POST | `/workspace/:projectId/meetings` | member | `title, agenda, startsAt, durationMins, meetUrl` (must be a Google Meet link) |
| DELETE | `/workspace/:projectId/meetings/:meetingId` | organiser or owner | |
| GET | `/workspace/:projectId/activity` | member | Latest 60 events |

## Admin

| Method | Path | Notes |
|---|---|---|
| GET | `/admin/stats` | Totals, 14-day signups/sales/revenue, projects by status |
| GET | `/admin/users` | `?q, banned, page` |
| PATCH | `/admin/users/:id` | `role?, isBanned?, note` |
| GET | `/admin/projects` | `?q, deleted, page` |
| DELETE | `/admin/projects/:id` | `note` (the owner is notified) |
| POST | `/admin/projects/:id/restore` | |
| GET | `/admin/orders` | `?status, page` |
| POST | `/admin/orders/:id/refund` | Not limited to the 7-day window |
| PATCH | `/admin/posts/:id` | `isHidden, note` |
| GET | `/admin/reports` | `?status=open\|resolved\|dismissed` |
| PATCH | `/admin/reports/:id` | `status, action (none\|hide\|remove\|ban), resolution` |
| GET | `/admin/audit` | Audit log |

All `/admin` routes require the admin role, and every change they make is written to the audit log.
