# Porting a screen from the old dashboard

The old dashboard is `D:\CampCode\CampForEnglishNewServer` (CRA, React 18,
antd, Bootstrap). This project replaces it screen by screen. Each port must:

1. **Keep every function the old screen has**:
   - every request, filter, column, modal, export and role check.
   - Read the old file(s) fully before writing.
   - Read the PHP behind each endpoint in `d:\CampCode\camp-for-english-back`
     whenever a request or response shape is unclear.
2. **Look like the rest of the new dashboard.** Use the building blocks below;
   don't invent a parallel style.
3. **Fix obvious bugs, but keep the behaviour.** For example: a check on
   `AdminData.type` that should read `AdminData[0].type`, a body the PHP
   ignores, or an error text sent where a URL was expected. Each fix must be
   listed in your report.

## Hard rules

- **Never change the backend.**
  - If a screen truly needs data no endpoint returns, write a NEW file under
    `camp-for-english-back/admin/v2/` (see the two that exist there for the
    style).
  - Make the screen work without it; it should fail quietly when the file is
    not uploaded yet.
  - Say so in your report.
- **No git commands. Don't push anything.**
- **Don't call the live API to change data.**
  - No add/edit/delete requests, and no logins.
  - Read-only GETs to check a response shape are fine, but prefer reading the
    PHP.
- **Only create files inside your own feature folder(s)**, `src/features/<name>/`.
  - Don't edit shared files: `app/router.jsx`, `layout/navigation.js`,
    `components/*`, `lib/*`, `styles/*`.
  - If you need a shared helper, put it in your feature folder.
  - If it is truly generic, say so in the report and the integrator will move it.
- **Register routes** by creating `src/features/<name>/routes.js`:

  ```js
  export default [
    { path: "absence", load: () => import("./AbsenceListPage") },
    { path: "absence/filter", load: () => import("./AbsenceFilterPage") },
  ];
  ```

  - Paths have no leading slash.
  - The integrator wires every `routes.js` into the router, inside the app shell.
  - Each page module default-exports the page component.
- **Check syntax before you finish**:

  ```
  npx esbuild "src/features/<name>/**/*.jsx" "src/features/<name>/**/*.js" --outdir=<your scratch dir> --log-level=error --jsx=automatic
  ```

  - Run it from the project root.
  - The `@/` imports are not resolved by this check, which is fine.
  - The integrator runs the full build.

## Stack

- React 18 (JS, no TypeScript)
- antd 5, themed in `src/theme/antdTheme.js`
- Tailwind CSS 4 (tokens in `src/styles/index.css`)
- TanStack Query 5
- React Router 6
- lucide-react icons (not antd icons, not react-icons)
- dayjs

The `@/` alias points to `src/`.

## Building blocks (read these files once)

| Need | Use |
|---|---|
| API calls | `@/lib/http`: `post(path, body)`, `get(path, params)`, `upload(path, formData, {onProgress, signal})`, `rows(data)`, `errorText(err)`, `ApiError` |
| Who is signed in | `useAuth()` from `@/features/auth/AuthContext`, which gives `{ admin, adminId, role, branchId, switchBranch, signOut }` |
| Role checks | `@/features/auth/roles`: `can(admin, ability)`, `isSuperAdmin(admin)`, `rawType(admin)`, `hasAccess(admin, key)`, `roleOf(admin)` |
| Messages/confirms | `const { message, modal } = App.useApp()` (antd), or `toast` from `@/lib/toast` outside components |
| Page title + breadcrumbs + actions | `@/components/PageHeader` (`title`, `subtitle`, `crumbs=[{label,to}]`, `actions`, `back`) |
| Small coloured labels | `Pill`, `Unassigned`, `isUnassigned`, `resultTone` from `@/components/Badges` |
| Student face | `StudentAvatar`, `AvatarStack` from `@/components/StudentAvatar` |
| One-click task buttons | `QuickAction` from `@/components/QuickAction` |
| Rich text | `RichTextEditor`, `isRichTextEmpty` from `@/components/RichTextEditor` |
| Uploads (image/video/voice/pdf) | `uploadMedia(kind, file, {onProgress, signal})`, `MEDIA`, `SEP`, `splitUrls` from `@/lib/media` |
| Voice recording | `useRecorder()` from `@/lib/useRecorder` |
| Excel export | `downloadSheet({fileName, sheetName, columns, rows, highlight})` from `@/lib/excel`, which loads exceljs lazily |
| Dates | `dateShort`, `dateRange`, `dateOnly`, `time12`, `daysLabel`, `textDir` from `@/lib/format` |
| Shared lookups | `useBranches`, `useActiveTracks`, `useRounds(branchId)`, `useLevels` from `@/features/common/lookups` |
| Groups list/options | `useGroupOptions()` from `@/features/groups/api` |
| Debounce | `useDebounced(value)` from `@/lib/useDebounced` |
| Class names | `cn(...)` from `@/lib/cn` |

### Good examples to copy the pattern from

- **A list with toolbar filters kept in the URL, server paging, a row action
  menu and modals:** `src/features/groups/GroupsPage.jsx`, `GroupModals.jsx`,
  `api.js`
- **A simple list with search and an export:**
  `src/features/sessions/AttendancePage.jsx`
- **Tabs, sections, Payments:** `src/features/students/StudentProfilePage.jsx`,
  `ProfileSections.jsx`
- **A drawer form with uploads:** `src/features/instructions/InstructionComposer.jsx`

## How things should look

- **Page structure:**
  - `<PageHeader>` at the top.
  - Then one `div.card` holding:
    - a toolbar: `div.flex.flex-wrap.gap-2.border-b.border-line.p-3.sm:p-4`;
    - an `antd Table` with `className="camp-table"`.
- **No horizontal-scroll tables crammed with buttons.**
  - Merge related columns: a name with its id or phone underneath, a date
    range in one cell.
  - Put the row's main action as one button and the rest in a `⋮` Dropdown.
  - Destructive actions are red, inside the menu, behind `modal.confirm`.
- **Search and filters:**
  - One search box and a few `Select` filters above the table.
  - Not the tiny filter icons inside column headers.
- **Labels are written for people**:
  - "Date completed", not `date_solve`.
  - "Unassigned", not `not assign yet`.
  - Fix spelling ("Complaint", "Refunds").
- **Every request is a React Query hook in the feature's `api.js`**:
  - `useQuery` for reads (stable `queryKey`).
  - `useMutation` for writes, which calls `invalidateQueries` on success.
  - Show `errorText(error)` in a red strip when a list fails to load.
- **Colours:** use the tokens. Never hard-code hex in JSX.
  - teal: `text-teal-900` for headings.
  - orange: antd `type="primary"` buttons; `bg-brand-50` / `text-brand-600`
    for highlights.
  - `bg-surface`, `border-line`, `text-muted`, `text-ink`.
- **Forms:**
  - antd `Form` with validation messages written as sentences.
  - Modals for short forms; a `Drawer` (width 560–720) for long ones.
- **Empty states and loading:** antd `Empty`, `Skeleton` and `Spin`. Nothing
  blank.

## Route map

These paths already exist in the new dashboard; link to them:

- `/groups`
- `/groups/:groupId/sessions`
- `/groups/:groupId/sessions/:sessionId/attendance`
- `/groups/:groupId/students`
- `/students/:studentId` (profile; tabs via hash `#reports`, `#payments`,
  `#notes`, `#instructions`)
- `/students/:studentId/reports/new`
- `/students/:studentId/reports/:assessmentId`
- `/instructions?group_id=`
- `/chats`
- `/chats/:studentId?room=<adminId>`

Old → new links:

| Old link | New link |
|---|---|
| `/students/list/:id/profile` | `/students/:id` |
| `groups/:g/students/:s/chat` | `/chats/:s` |
| `/groups/:id/students` | the same path |

## Report back

Finish with a short report:

- every route you created;
- every old file you covered, and any function you could not port and why;
- bugs you fixed;
- any `admin/v2` file you added;
- any shared helper you think should move to `components/` or `lib/`.
