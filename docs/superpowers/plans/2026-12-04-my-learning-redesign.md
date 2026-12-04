# My Learning Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild `/my-learning` as a Udemy-style band + tabs + course grid, with goals/activity under "Learning tools".

**Architecture:** Pure helpers (`filterAndSortCourses`) in `src/data/learning.ts`; presentational components in `src/components/learning/` (`MyCourseCard`, `ResumeStrip`); the route composes them and keeps its existing data derivation.

**Tech Stack:** React 19, TS, TanStack Router, Tailwind v4, vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-04-my-learning-redesign-design.md`

## Global Constraints
- Navy band uses `bg-navy text-navy-foreground`; JAIN tokens only.
- No edits to `use-enrollment.ts`, `courses.ts`, routes or `routeTree.gen.ts`.
- Keep `LearningWelcome`, `LearningStats`, `ContinueLearningCard` files and their component tests.
- Empty-state copy "You haven't enrolled in any courses yet" and links unchanged.
- `npm test` green; tsc stays at the 11-error baseline; no horizontal overflow at 375px.

## Review Focus
- Search with leading/trailing spaces or different case → still matches (Task 1).
- Sort "Recently accessed" with courses never accessed → they go last, stable by title (Task 1).
- 100% course must never appear in the Continue strip or In progress tab (Task 3).
- A user with no name → "Welcome back" without a dangling comma (Task 3).
- Completed tab with zero courses → message, not an empty grid (Task 3).

---

### Task 1: `filterAndSortCourses` helper
**Files:** Modify `src/data/learning.ts`; Test `src/test/my-learning-grid.test.tsx`
**Produces:** `type MyCourseSort = "recent" | "title" | "progress"`;
`filterAndSortCourses<T extends { c: Course; p: { percent: number } }>(items: T[], opts: { query: string; sort: MyCourseSort; accessed: Record<string, number> }): T[]`
- [ ] Failing tests: query `"  GIT "` matches "Git and GitHub…"; `title` sorts A–Z; `progress` sorts high→low; `recent` sorts by accessed desc, unaccessed last ordered by title.
- [ ] Run → FAIL; implement; run → PASS; commit `feat(my-learning): search and sort helper`.

### Task 2: `MyCourseCard` and `ResumeStrip`
**Files:** Create `src/components/learning/MyCourseCard.tsx`, `src/components/learning/ResumeStrip.tsx`; Test same file as Task 1.
**Produces:**
- `MyCourseCard({ course: Course; percent: number; resumeLessonId: string; started: boolean })` — "Start course" when `!started`; `{percent}% complete` + progressbar when in progress; "Completed" + links "Certificate" (`/certificates`) and "Review" (`/courses/$slug`) when 100.
- `ResumeStrip({ course: Course; lessonId: string; lessonTitle?: string | undefined; percent: number })` — `section aria-label="Continue where you left off"`, "Next: {lessonTitle}", "Resume" link to `/learn/$slug/$lessonId`.
- [ ] Failing tests for the three card states and strip link; FAIL; implement; PASS; commit `feat(my-learning): course card and resume strip`.

### Task 3: Compose the page and rewrite route tests
**Files:** Modify `src/routes/my-learning.tsx`, `src/test/my-learning-redesign.test.tsx` (route-integration `describe` only).
- Band with `h1` "My learning", greeting + stats line, `role="tablist"` tabs with counts; ResumeStrip on All/In progress when `top`; toolbar (search + sort `select aria-label="Sort courses"`) on course tabs; grid of `MyCourseCard`; per-tab empty messages ("No courses in progress.", "No completed courses yet.", "No courses match "{q}"."); Learning tools → existing Goals + Activity panels with current props.
- [ ] Rewrite States A–D: A empty state + Python link + no strip; B strip present, "In progress (n)" tab, card "% complete"; C completed card shows Certificate + Review links, strip absent; D missing lesson ids/timestamps doesn't crash. Add: switching to Learning tools shows the goals panel; search filters cards.
- [ ] FAIL; implement; PASS; full `npm test`; tsc baseline; commit `feat(my-learning): Udemy-style dashboard`.

### Task 4: Browser check
- [ ] Screens at 1440×900 and 375×812 with seeded enrollments; no overflow; no console errors; fix and commit.
