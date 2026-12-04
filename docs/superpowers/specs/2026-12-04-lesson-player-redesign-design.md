# Lesson player redesign (Udemy-style) — design

**Route:** `/learn/$slug/$lessonId` (`src/routes/learn.$slug.$lessonId.tsx`)
**Date:** 2026-12-04 · **Owner:** Ojash

## Intent

Make the lesson player feel like a focused course player in the style of Udemy's:
the video is the first thing on screen, course content sits beside it, and study
tools (notes, Q&A) sit under it. Today the page stacks the floating site header
and a breadcrumb row (~260px of chrome) above the lesson, and the sidebar's
`sticky top-16` offset does not match the real header height. Fixing that wasted
top area is a primary goal, not a side effect.

## Goals

- One slim player bar replaces the site header + breadcrumb row on lesson pages.
- Video stage starts directly under the bar, full width of the content column.
- "Course content" curriculum moves to the **right**.
- Tabs under the video: **Overview, Notes, Q&A, Resources, Transcript**.
- New: per-lesson **Notes** and a device-local **Q&A**.
- Keep the JAIN look (navy / gold tokens, existing fonts). Borrow Udemy's
  layout and flow, not its colours or branding.

## Non-goals

- No change to progress / enrollment logic (`use-enrollment.ts`, `courseProgress`,
  `visitLesson`, `setLessonComplete`) beyond calling it from new places.
- No backend for notes or Q&A.
- Quiz (`/learn/$slug/quiz`) and exam (`/learn/$slug/exam`) pages are unchanged
  and keep the normal site header and footer.
- `/my-learning` is not touched (separate, later piece of work).

## Anti-goals

- Q&A must not look like a real shared forum. It is clearly labelled
  "Demo · saved on this device only".
- Notes must not pretend to sync to video time (see constraints).
- No regressions on mobile: nothing may overflow at 375px.

## Constraints

- Lesson videos are cross-origin iframes (`LessonVideo.tsx`) or a placeholder,
  so the page cannot read playback time. Notes take an **optional typed
  timestamp** (`m:ss`), validated, not auto-captured.
- Lesson IDs are positional (`"<module>-<lesson>"` from `flattenLessons`). Notes
  and Q&A keyed on them can drift if a course is re-ordered; acceptable for a
  device-local demo, called out in code comments.
- Storage follows the existing pattern in `use-enrollment.ts`: one localStorage
  key, try/catch around reads/writes, in-memory cache + subscribe for React.
- Lovable rules (AGENTS.md): no migrations, no generated files edited.
  `routeTree.gen.ts` is not touched; no new routes are added.

## Approaches considered

| | Approach | Trade-off |
|---|---|---|
| **A (chosen)** | Dedicated player layout: hide `SiteHeader` + `SiteFooter` on lesson routes, render a slim navy player bar inside the page | Matches Udemy, removes the stacked-chrome problem at the root. Needs a small, targeted change in `__root.tsx`. |
| B | Keep site header, put title/progress into its compact pill mode, drop the breadcrumb row | Least disruptive, keeps search, but still ~100px of chrome and less focused. |
| C | Full-screen "theatre" overlay over the app | Most immersive, but focus trapping, back-button and scroll-lock add risk. |

The user picked **A**.

## Design

### Layout (≥ lg)

```
┌───────────────────────────────────────────────────────────────┐
│ [JAIN] │ Git and GitHub for Beginners     ◔ 3/10   ← My Learning│  navy bar, h-14
├──────────────────────────────────────────┬────────────────────┤
│                                          │ Course content  ✕  │
│ ‹            ▶  video stage            › │ ▾ 1. VC Basics 1/2 │
│          (aspect-video, dark bg)         │   ☑ Why VC?   10m  │
├──────────────────────────────────────────┤   ☐ Install   12m  │
│ Overview | Notes | Q&A | Resources | Tx  │ ▸ 2. Workflow 0/3  │
│                                          │ ▸ 3. GitHub   0/3  │
│ tab content (max-w-4xl)                  │ ▸ 4. Final    0/2  │
│                                          │ [Final assessment] │
└──────────────────────────────────────────┴────────────────────┘
```

- **Player bar** (new `PlayerTopBar`): navy background, `h-14`, sticky top-0.
  Left: JAIN logo link to `/`, divider, course title (truncate) linking to
  `/courses/$slug`. Right: progress ring (SVG, percent) + "x of y lessons",
  "← My Learning" link. Below `lg`: title truncates, progress collapses to the
  ring only, and a "Course content" button opens the drawer.
- **Video stage**: full width of the left column, dark (`bg-navy`) band, video
  centred at `aspect-video` with a max height of `calc(100vh - 3.5rem - 3rem)`
  so it always fits on a laptop screen. Prev / next lesson as round arrow buttons
  on the left/right edges of the stage (hidden when there is no prev/next).
  Placeholder video keeps its current behaviour.
- **Lesson header** moves under the stage, inside the tab area's top: lesson
  title, "Module N: title · Video · m min", and the **Mark as complete** toggle
  (same `setLessonComplete` + toast as today).
- **Course content sidebar**: right side, `w-96`, sticky under the bar
  (`top-14`, `h-[calc(100vh-3.5rem)]`), own scroll. Header "Course content" with
  a close button (collapses it, video column widens; a "Course content" button
  appears in the bar to reopen). Modules collapsible as today, showing
  `done/total · total minutes`. Each lesson row: **checkbox** (toggles complete
  without navigating), title, play icon + minutes; current lesson highlighted.
  Final assessment link at the bottom when the course has a quiz.

### Below lg

- Sidebar hidden; **"Course content" becomes the first tab** in the tab strip
  (Udemy's mobile pattern). The drawer button in the bar is not needed then.
- Tab strip scrolls horizontally when it does not fit; no page-level overflow
  at 375px.

### Tabs

- **Overview**: lesson description (existing `lessonContent`), plus a small
  "About this course" block: instructor, level, lesson count, total time
  (all from `Course`).
- **Notes** (new):
  - Composer: textarea + optional timestamp input (`m:ss`, validated) +
    "Save note". Ctrl/⌘+Enter saves.
  - List of this lesson's notes, newest first: timestamp chip (if any), text,
    created date, edit and delete (delete asks for confirm via `alert-dialog`).
  - Filter toggle: "This lesson" / "All lessons in this course"; in the
    all-lessons view each note shows its lesson title, linking to that lesson.
  - Empty state explains notes are saved on this device.
- **Q&A** (new, demo):
  - Banner: "Demo · questions are saved on this device only".
  - Ask form: title + details. List of this lesson's questions, newest first,
    each expandable with replies; anyone (the current user) can add a reply.
  - Author shown from `useAuth()` user name, falling back to "You".
- **Resources** and **Transcript**: unchanged behaviour, restyled to the new tab
  panel.

### Data

New `src/hooks/use-lesson-notes.ts` and `src/hooks/use-lesson-qa.ts`, each
following the `use-enrollment.ts` pattern (single localStorage key, cache,
subscribe/`useSyncExternalStore`, safe on SSR):

```ts
interface LessonNote { id: string; course: string; lesson: string; text: string; at?: number /* seconds */; created: string; updated?: string }
interface QaReply   { id: string; author: string; text: string; created: string }
interface QaThread  { id: string; course: string; lesson: string; author: string; title: string; body: string; created: string; replies: QaReply[] }
```

Keys: `jain-lesson-notes-v1`, `jain-lesson-qa-v1`.

### Root layout change

`src/routes/__root.tsx`: hide `SiteHeader` and `SiteFooter` when the pathname
matches a lesson route (`/learn/<slug>/<lessonId>` where `lessonId` is not
`quiz` or `exam`). One small helper `isLessonPlayerPath(pathname)` in
`src/lib/`, unit-tested.

### Files

- Edit: `src/routes/learn.$slug.$lessonId.tsx` (layout), `src/routes/__root.tsx`
- New: `src/components/player/` (`PlayerTopBar`, `CourseContent`,
  `NotesPanel`, `QaPanel`, `ProgressRing`), `src/hooks/use-lesson-notes.ts`,
  `src/hooks/use-lesson-qa.ts`, `src/lib/player-path.ts`
- Tests: path helper, notes store (add/edit/delete/filter, timestamp parsing),
  Q&A store (ask/reply), and a render test of the player (bar shows progress,
  sidebar toggling, mark complete, tabs switch, mobile "Course content" tab).

## Left to the builder

- Exact spacing, icon choices and hover states within the JAIN tokens.
- Whether the progress ring shows a tooltip.
- Keyboard shortcuts beyond ⌘+Enter for notes (none required).
