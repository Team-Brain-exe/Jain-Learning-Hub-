# My Learning dashboard redesign (Udemy-style) — short design

**Route:** `/my-learning` (`src/routes/my-learning.tsx`) · **Date:** 2026-12-04 · **Owner:** Ojash

## Intent
Make the learner dashboard feel like Udemy's "My learning": a title band with tabs and a
grid of your courses, matching the new navy lesson-player bar. Manthan's widgets that carry
real features (weekly goal + milestones, recent activity) stay, under a "Learning tools" tab.

## Approaches
- **A (chosen):** Udemy band + tabs + grid; goals/activity move to a Learning tools tab;
  stats shrink to a line in the band.
- B: pure Udemy; drop goals/activity from the page. Rejected: loses a working feature.
- C: grid with a goals/activity sidebar. Rejected: busier, less like the reference.

## Design
- **Band** (navy, full width): `h1` "My learning"; line "Welcome back, {first name}" (or
  "Welcome back") · "{n} course(s) · {x} lesson(s) done · {y} completed"; tablist:
  All courses (n) · In progress (n) · Completed (n) · Learning tools.
- **Continue where you left off**: one compact row (thumbnail, title, "Next: lesson",
  progress, Resume link to the resume lesson) for the top resumable in-progress course,
  shown on All and In progress tabs only. Same "top" rule as today.
- **Toolbar**: search input (`aria-label="Search my courses"`, title match, case-insensitive)
  and sort select (Recently accessed · Title A–Z · Progress). Hidden on Learning tools.
- **Grid**: 1 / 2 (sm) / 3 (lg) / 4 (xl) columns. Card: thumbnail (play overlay on hover,
  links to resume lesson), category chip, title → course page, instructor, then
  - not started: "Start course"; in progress: bar + "{p}% complete";
  - completed: "✓ Completed" + "Certificate" (`/certificates`) + "Review" (course page).
- **Empty states**: no enrollments → existing empty state (copy + Explore Courses +
  Try Python Fundamentals). Tab with none → short message. Search with no match → message.
- **Learning tools**: `LearningGoalsPanel` + `LearningActivityPanel` side by side (lg),
  stacked below, props unchanged.

## Non-goals
No changes to `use-enrollment.ts`, `courses.ts` logic, or routes; tab not stored in URL.
`LearningWelcome`, `LearningStats`, `ContinueLearningCard` stay in the repo (unused by the page).

## Tests
Rewrite the 4 route-level tests in `src/test/my-learning-redesign.test.tsx` (States A–D) for the
new layout; component tests untouched. New tests for card states, tabs, search, sort.
