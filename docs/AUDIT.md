# Parity audit: old dashboard vs new dashboard

**Goal:** prove that every function of the old screen exists in the new one and
behaves the same, then fix every gap. The user's words: every item must match
the old dashboard.

- **Old dashboard:** `D:\CampCode\CampForEnglishNewServer`.
  - `src/routes/layouts-routes.js` maps paths to components and roles.
  - The sidebar is `src/component/common/sidebar/menu.js`.
- **New dashboard:** `D:\CampCode\CampForEnglishDashboard`.
  - Conventions are in `docs/PORTING.md`; read it first.
  - Routes are in each `src/features/*/routes.js` and `src/app/router.jsx`.
  - Old URLs are mapped in `src/app/legacyRedirects.jsx`.
- **Backend:** `d:\CampCode\camp-for-english-back` (read-only for you).

## Method

For each old screen in your scope:

1. **Read the old file completely and build an inventory.** List every item a
   user can see or do. Cover these categories:
   - **Data shown:** every column or field. Check the same data source and the
     same formatting meaning (dates, money, statuses).
   - **Filters, search, tabs, sorting and paging,** and what each sends to the
     server.
   - **Buttons and menu items:** what each does, and who can see it (role
     checks on `AdminData[0].type`, the permission strings).
   - **Modals and drawers:** every field, default value, option list,
     validation and the exact request body sent.
   - **Requests:**
     - the endpoint;
     - the body and query field names and values;
     - when it fires;
     - which response fields are used.
   - **Exports:** file name, sheets, columns and colours.
   - **Navigation:** where each link goes, and what is passed along.
   - **Messages after success or failure.**
2. **Find the matching new screen(s)** and check each inventory item.
3. **Fix every gap directly** in the new feature files of your scope. Do the
   same if the new screen sends a different body (field names, missing fields,
   wrong types) or reads a different response field. Compare with the PHP when
   in doubt.
4. **Do NOT undo the intentional improvements** that are listed in code
   comments or are obvious bug fixes. Examples: a check that should read
   `[0].type`, a body field the PHP never reads, a fixed crash, a layout
   merge, column header filters turned into one toolbar search.
   - These count as "intentional difference" items, with the reason.
   - Exception: if an "improvement" actually removed something users could
     do, restore it.
5. **Check the result:**
   - Syntax-check what you changed (`npx esbuild <files> --outdir=<scratch> --log-level=error --jsx=automatic`).
   - Run `npx vite build --outDir <your scratch dir>` once at the end. Use
     your own scratch output directory, never the project's `dist`.
   - If it fails because of a file outside your scope, report it; don't edit
     that file.

## Rules

- Edit only files inside the feature folders in your scope.
  - Need a change in a shared file (`src/components`, `src/lib`, `src/layout`,
    `src/app`, `src/styles`, or another feature)? Don't make it; describe the
    exact change in your report.
- No backend edits.
- No git commands.
- No live API calls that change data, and no logins. Read the PHP instead.
- Keep the new design (see PORTING.md). Parity means the same functions, not
  the old look.

## Report

1. **A parity table per old screen:**
   - the inventory item;
   - its status, one of:
     - ✅ same
     - 🔧 fixed now (what you changed)
     - ⚠️ intentional difference (why)
     - ❌ could not fix (why);
   - where it lives in the new code.

   Keep each row short.
2. **Shared-file changes needed,** if any.
3. **The build result.**
