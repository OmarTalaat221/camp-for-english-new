# Camp For English · Dashboard (redesign)

The staff dashboard rebuilt from the *Dashboard UI/UX Redesign Brief*: same
functions and the same PHP API as the current dashboard, with a new layout,
role-based views and the logo's colours.

The current dashboard (`CampForEnglishNewServer`) is untouched and keeps
running. This project replaces it screen by screen.

## Run

```bash
npm install
cp .env.example .env    # API address; defaults to the live server
npm run dev             # http://localhost:5173
npm run build           # production build in dist/
```

## Stack

Vite 6 · React 18 · antd 5 (themed) · Tailwind CSS 4 · TanStack Query 5 ·
React Router 6 · lucide-react icons · Plus Jakarta Sans.

Performance:
- Every screen is a separate lazy chunk.
- Excel, PDF and HTML-sanitising libraries load only when they are used.
- Server data is cached and shared between screens by React Query.

## Structure

```
src/
  app/            App providers (theme, query cache, auth) and the router
  layout/         AppShell, the single Sidebar, Topbar, navigation.js
  components/     Shared UI: PageHeader, QuickAction, Badges, StudentAvatar…
  lib/            http client, storage, formatting, Excel export
  theme/          antd theme (mirrors the tokens in styles/index.css)
  styles/         Tailwind entry + design tokens (@theme)
  features/
    auth/         login, session, roles.js (who sees what), session guards
    groups/       Groups workspace + its modals
    sessions/     Sessions list + attendance for a session
    groupStudents/  A group's students + Notes drawer
    students/     Student profile
    assessments/  SS Profile / reports: fill form, live preview, editor page
    v2/           Calls to the new backend endpoints (admin/v2/)
```

Each feature owns its `api.js` (queries + mutations) and its screens.

## Rules worth knowing

- **Requests**: POST bodies go out as a JSON string (`lib/http.js`). This keeps
  them "simple" requests with no CORS preflight, which would run the PHP script
  twice. A reply whose `status` is not `"success"` becomes an `ApiError` carrying
  the server's message.
- **Session**: same localStorage keys as the current dashboard (`AdminData`,
  `device_serial`, `CurrentBranchId`). The rules are the same too:
  - One device per account: signing in here signs the same account out
    everywhere else.
  - An hour of inactivity signs out, with a warning 10 seconds before.
- **Roles**: `features/auth/roles.js` is the only place that decides visibility.
  - `instructor` = teacher
  - `employee` = admin
  - `superVisor` and `super_admin` = supervisor
  - The sidebar follows each admin's `access` permissions, exactly as before.
- **Design tokens**: the brand teal `#053D3C` and orange `#EB5D22` are sampled
  from the logo.
  - Quick actions have one pastel each: attendance green, instructions peach,
    students blue, chat purple.

## Backend additions (admin/v2/)

These are new files only; no existing endpoint is changed. Until they are
uploaded, the screens leave out what they add.

| File | Used for |
|---|---|
| `admin/v2/groups_students_preview.php` | Student faces next to each group's count |
| `admin/v2/group_notes_count.php` | "Notes (n)" on each student in a group |
| `admin/v2/filter_absence.php` | Absence filter without the duplicate rows the old endpoint returns |
| `admin/v2/branch_students.php` | Branch students with levels left and placement data |

## Phases

1. **Done**:
   - Base: login, sidebar, roles, design system.
   - Groups workspace.
   - Sessions & attendance.
   - Group students with the Notes drawer.
   - Student profile.
   - SS Profile split-screen editor.
2. **Done**:
   - Instructions: rich text, images, videos, voice (upload or record) and PDF/PPT.
   - Messages: the Firestore chat, inbox and chat side by side, plus a live unread bell.
3. **Done**: every remaining screen of the old dashboard:
   - Students list, certificates, notes, feedback, place rate.
   - Absence, overview, tickets.
   - Finance, packages.
   - Levels and content, tracks.
   - Question banks, placement.
   - Branches, rounds and upgrades, admins.
   - Posts, forms.

   Old URLs redirect to the new ones (`src/app/legacyRedirects.jsx`).
   Feature folders register their screens in `routes.js`, picked up
   automatically. See `docs/PORTING.md`.

## Chat notes

- Chat is Firestore, not a socket server.
- Rooms are `rooms/{instructorId}_room_{studentId}`, the same documents the
  mobile app reads.
- Older pages are moved into MySQL as before (`admin/chat/archive_messages.php`).
