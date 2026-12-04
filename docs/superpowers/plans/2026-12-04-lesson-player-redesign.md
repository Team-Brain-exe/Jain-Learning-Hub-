# Lesson Player Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn `/learn/$slug/$lessonId` into a focused, Udemy-style course player with a slim player bar, right-hand course content, and Notes + demo Q&A tabs.

**Architecture:** `__root.tsx` hides the site header/footer on lesson-player paths (pure helper in `src/lib/player-path.ts`). The route file keeps data loading and composes new focused components from `src/components/player/`. Notes and Q&A are device-local stores mirroring `use-enrollment.ts` (single localStorage key, cache, `useSyncExternalStore`).

**Tech Stack:** React 19, TypeScript, TanStack Router, Tailwind v4, lucide-react, sonner, shadcn `alert-dialog`/`textarea`, vitest + Testing Library (jsdom).

**Spec:** `docs/superpowers/specs/2026-12-04-lesson-player-redesign-design.md`

## Global Constraints

- Keep JAIN tokens (`navy`, `gold`, `primary`, `success`, `muted`); no Udemy colours or branding.
- No changes to progress logic in `use-enrollment.ts`; only call `setLessonComplete`, `visitLesson`, `useLearner`.
- Do not edit `routeTree.gen.ts` or add routes; quiz/exam pages keep the site header and footer.
- Storage keys exactly `jain-lesson-notes-v1` and `jain-lesson-qa-v1`; every localStorage read/write wrapped in try/catch; SSR-safe (`typeof window === "undefined"` → empty).
- Q&A shows the copy "Demo · questions are saved on this device only".
- No horizontal page overflow at 375px.
- `npm test` must stay green (330 existing tests).

## Review Focus

- Corrupt / non-JSON value under a storage key → store returns empty, page renders (tests in Tasks 2 and 3).
- Timestamp input like `"90"`, `"1:5"`, `"1:75"`, `" 4:30 "`, `"1:02:03"` → only `m:ss`/`h:mm:ss` with seconds < 60 accepted; invalid shows an inline error and does not save (Task 2).
- Empty / whitespace-only note, question or reply → submit is disabled, nothing stored (Tasks 2, 3, 5).
- Path `/learn/x/quiz`, `/learn/x/exam`, `/learn/x/1-1/` (trailing slash), `/learn/x` → header hidden only for real lesson paths (Task 1).
- Toggling a lesson checkbox in Course content must not navigate away from the current lesson (Task 4).

---

### Task 1: Hide site chrome on lesson-player paths

**Files:**
- Create: `src/lib/player-path.ts`
- Modify: `src/routes/__root.tsx` (RootComponent, ~lines 125-145)
- Test: `src/test/player-path.test.ts`

**Interfaces:**
- Produces: `isLessonPlayerPath(pathname: string): boolean`

- [ ] **Step 1: Write the failing test** — `it.each` cases:
  `"/learn/git/1-1"` → true, `"/learn/git/1-1/"` → true, `"/learn/git/quiz"` → false, `"/learn/git/exam"` → false, `"/learn/git"` → false, `"/courses/git"` → false, `"/"` → false.
- [ ] **Step 2:** `npx vitest run src/test/player-path.test.ts` → FAIL (module not found).
- [ ] **Step 3:** Implement with a regex on `^/learn/[^/]+/([^/]+)/?$` excluding `quiz|exam`. In `__root.tsx` read `useLocation({ select: l => l.pathname })` and skip `<SiteHeader />` and `<SiteFooter />` when true.
- [ ] **Step 4:** Test passes; `npm test` green.
- [ ] **Step 5:** Commit `feat(player): hide site chrome on lesson pages`.

### Task 2: Notes store

**Files:**
- Create: `src/hooks/use-lesson-notes.ts`
- Test: `src/test/lesson-notes.test.ts`

**Interfaces:**
- Produces:
  - `interface LessonNote { id: string; course: string; lesson: string; text: string; at?: number; created: string; updated?: string }`
  - `parseTimestamp(input: string): number | null | undefined` — `""`/whitespace → `undefined` (no timestamp), valid → seconds, invalid → `null`
  - `formatTimestamp(seconds: number): string` — `270` → `"4:30"`, `3723` → `"1:02:03"`
  - `addNote(course, lesson, text, at?): LessonNote | null` (null when text trimmed empty)
  - `updateNote(id, text, at?): void`, `deleteNote(id): void`
  - `useCourseNotes(course: string): LessonNote[]` newest first
  - `_resetNotesStore(): void` (tests only: clears cache)

- [ ] **Step 1: Failing tests:** parse cases (`"4:30"`→270, `" 4:30 "`→270, `"1:02:03"`→3723, `""`→undefined, `"90"`→null, `"1:5"`→null, `"1:75"`→null, `"abc"`→null); format cases; add/update/delete round-trip persisted under `jain-lesson-notes-v1`; whitespace text → `null` and nothing stored; corrupt JSON in key → `useCourseNotes` (via `renderHook`) returns `[]`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement following `use-enrollment.ts` pattern; ids via `crypto.randomUUID()`; comment that lesson ids are positional and may drift if a course is reordered.
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat(player): device-local lesson notes store`.

### Task 3: Q&A store

**Files:**
- Create: `src/hooks/use-lesson-qa.ts`
- Test: `src/test/lesson-qa.test.ts`

**Interfaces:**
- Produces:
  - `interface QaReply { id; author; text; created }`, `interface QaThread { id; course; lesson; author; title; body; created; replies: QaReply[] }` (all strings except `replies`)
  - `askQuestion(course, lesson, author, title, body): QaThread | null` (null when title trimmed empty)
  - `addReply(threadId, author, text): void` (no-op on empty text / unknown id)
  - `useLessonQa(course: string, lesson: string): QaThread[]` newest first
  - `_resetQaStore(): void`

- [ ] **Step 1: Failing tests:** ask + reply persist under `jain-lesson-qa-v1`; threads filtered by course+lesson; empty title → null; empty reply ignored; corrupt JSON → `[]`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement (same pattern). **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat(player): device-local demo Q&A store`.

### Task 4: Player chrome components

**Files:**
- Create: `src/components/player/ProgressRing.tsx`, `PlayerTopBar.tsx`, `CourseContent.tsx`
- Test: `src/test/player-components.test.tsx` (reuse the `Link` mock from `my-learning-redesign.test.tsx`)

**Interfaces:**
- Produces:
  - `ProgressRing({ percent, size? = 36 })` — SVG with `role="img"` and `aria-label="{percent}% complete"`
  - `PlayerTopBar({ course: Course; percent: number; done: number; total: number; onOpenContent?: () => void })` — `h-14` navy sticky bar; logo → `/`; title → `/courses/$slug`; ring + "`{done} of {total}`" (text hidden below sm); "My Learning" link; renders a "Course content" button only when `onOpenContent` is set
  - `CourseContent({ course; lessons: FlatLesson[]; currentId: string; completed: string[]; hasQuiz: boolean; onClose?: () => void })` — heading "Course content"; modules collapsible, current module open, header shows `{done}/{total} · {minutes} min`; each row: checkbox (`aria-label="Mark {title} complete"`) calling `setLessonComplete`, lesson `Link`, minutes; current row `aria-current="page"`; quiz link "Take final assessment" when `hasQuiz`

- [ ] **Step 1: Failing tests:** ring label; top bar shows "3 of 10" and links; CourseContent: clicking a checkbox calls `setLessonComplete(slug, id, true)` (mock `@/hooks/use-enrollment`) and does not call navigate; collapsing a module hides its lessons; current lesson has `aria-current`.
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat(player): top bar, progress ring and course content panel`.

### Task 5: Notes and Q&A panels

**Files:**
- Create: `src/components/player/NotesPanel.tsx`, `src/components/player/QaPanel.tsx`
- Test: `src/test/player-panels.test.tsx`

**Interfaces:**
- Consumes: Task 2 and Task 3 exports.
- Produces:
  - `NotesPanel({ course: Course; lessons: FlatLesson[]; lessonId: string })` — textarea (`aria-label="Note"`), timestamp input (`aria-label="Timestamp (optional)"`, placeholder `m:ss`), "Save note" button (disabled when text empty), ⌘/Ctrl+Enter saves, inline error "Use m:ss, e.g. 4:30" for invalid; scope toggle "This lesson" / "All lessons"; each note: timestamp chip, text, date, Edit, Delete (confirm via `AlertDialog`); in "All lessons" each note shows a link to its lesson; empty state "Notes are saved on this device."
  - `QaPanel({ courseSlug: string; lessonId: string; authorName: string })` — banner with the exact demo copy; form (title required, details optional); thread list; each thread expands to replies + reply box.

- [ ] **Step 1: Failing tests:** save note with `4:30` shows chip `4:30`; invalid `1:75` shows error and saves nothing; Save disabled for whitespace; delete asks to confirm then removes; "All lessons" shows notes from another lesson; Q&A banner text present; ask → thread appears; reply appears under thread.
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat(player): notes and demo Q&A tabs`.

### Task 6: Compose the new player page

**Files:**
- Modify: `src/routes/learn.$slug.$lessonId.tsx` (replace `LessonView` layout; keep loader, head, `LessonPage`, `VideoPlaceholder`)
- Test: `src/test/lesson-player.test.tsx`

**Interfaces:**
- Consumes: Tasks 4–5 components, `useAuth()` (`user?.name ?? "You"`).

Layout per spec: `PlayerTopBar`; row of [left column: dark video stage (video max-h `calc(100vh-6.5rem)`, round prev/next buttons on edges, `aria-label="Previous lesson"`/`"Next lesson"`, hidden when absent) → lesson header (title, meta, Mark as complete toggle with existing toast) → tab strip (`role="tablist"`, horizontally scrollable)] and [right: `CourseContent` in `aside` `w-96` sticky `top-14 h-[calc(100vh-3.5rem)]`, `hidden lg:block`, closable → top bar gets `onOpenContent`]. Tabs: `content` (only below lg, label "Course content", rendered first), `overview` (description + About this course: instructor, level, lesson count, total minutes), `notes`, `qa` ("Q&A"), `resources`, `transcript` (existing bodies). Reset to `overview` on lesson change, but keep `content` selected if the user is on mobile and chose it. Remove the old breadcrumb bar and mobile drawer.

- [ ] **Step 1: Failing render test** (mock router `Link`/`useNavigate`, `Route.useLoaderData`/`useParams` via the route's component with a real course from `courses`): shows lesson title as `h1`; tablist has Overview, Notes, Q&A, Resources, Transcript; clicking "Mark as Complete" calls `setLessonComplete`; Next lesson button calls navigate with next id; on first lesson "Previous lesson" is absent.
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** PASS, then full `npm test` green.
- [ ] **Step 5:** Commit `feat(player): Udemy-style lesson player layout` (include spec + plan docs).

### Task 7: Verify in the browser

- [ ] `npm run build` succeeds; `npx tsc --noEmit` error count not above the 11 baseline.
- [ ] With dev server on :8080, open `/learn/git-and-github-for-beginners/1-1` (or the enrolled course slug): no site header/footer; bar ~56px; video fits above the fold at 1440×900; sidebar on the right and closable; notes and Q&A persist across reload; `/learn/<slug>/quiz` still shows the site header.
- [ ] 375px width: no horizontal scroll; "Course content" is the first tab.
- [ ] Fix anything found; commit.
