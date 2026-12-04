import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Search, SlidersHorizontal, X } from "lucide-react";
import homeCss from "@/components/home/home.css?url";
import { categories, durationBuckets, filterCourses, type SortKey } from "@/data/courses";
import { useAllCourses } from "@/data/platform";
import { CatalogCard } from "@/components/courses/CatalogCard";
import { fetchCourses, getStoredToken, type BackendCourse } from "@/lib/api-client";
import { mapBackendCourse } from "@/lib/backend-course-mapper";

type CatalogSearch = { q?: string | undefined; category?: string | undefined };

export const Route = createFileRoute("/courses/")({
  validateSearch: (s: Record<string, unknown>): CatalogSearch => ({
    q: typeof s["q"] === "string" && s["q"] ? s["q"] : undefined,
    category: typeof s["category"] === "string" && s["category"] ? s["category"] : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Explore Courses — JAIN FET Learning Hub" },
      {
        name: "description",
        content:
          "Search and filter faculty-reviewed courses by category, level, duration and type.",
      },
      { property: "og:title", content: "Explore Courses — JAIN FET Learning Hub" },
      { property: "og:description", content: "Find the right course to build your next skill." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    // Reuse the homepage look: its scoped palette/patterns and the display face.
    links: [
      { rel: "stylesheet", href: homeCss },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Inter+Tight:wght@500;600;700;800&display=swap",
      },
    ],
  }),
  component: Catalog,
});

function toggle(list: string[], v: string) {
  return list.includes(v) ? list.filter((x) => x !== v) : [...list, v];
}

function Group({
  title,
  options,
  value,
  onChange,
}: {
  title: string;
  options: { id: string; label: string }[];
  value: string[];
  onChange: (v: string[]) => void;
}) {
  return (
    <fieldset className="border-b border-border py-5 last:border-b-0 last:pb-0">
      <legend className="float-left mb-3 w-full font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
        {title}
      </legend>
      <div className="clear-left flex flex-wrap gap-2">
        {options.map((o) => {
          const on = value.includes(o.id);
          return (
            <label key={o.id} className="cursor-pointer">
              <input
                type="checkbox"
                checked={on}
                onChange={() => onChange(toggle(value, o.id))}
                className="peer sr-only"
              />
              <span
                className={`inline-flex items-center rounded-full border px-3 py-1.5 text-[13px] font-semibold transition peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary ${
                  on
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card text-foreground/80 hover:border-primary/50 hover:text-foreground"
                }`}
              >
                {o.label}
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

/** Quick category chips in the hero, cycling the homepage chip colours. */
const CHIP_TONES = [
  "bg-white text-navy",
  "bg-(--h-yel) text-navy",
  "bg-(--h-grn) text-navy",
  "bg-white/15 text-white ring-1 ring-white/40",
] as const;

function Catalog() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/courses/" });

  const [q, setQ] = useState(search.q ?? "");
  const [cats, setCats] = useState<string[]>(search.category ? [search.category] : []);
  const [levels, setLevels] = useState<string[]>([]);
  const [durations, setDurations] = useState<string[]>([]);
  const [types, setTypes] = useState<string[]>([]);
  const [sort, setSort] = useState<SortKey>("popular");
  const [showFilters, setShowFilters] = useState(false);

  const [backendCourses, setBackendCourses] = useState<BackendCourse[]>([]);
  const [backendLoading, setBackendLoading] = useState(false);
  const [backendError, setBackendError] = useState<string | null>(null);

  const localCourses = useAllCourses();
  const token = getStoredToken();

  useEffect(() => {
    let active = true;

    if (!token) {
      setBackendCourses([]);
      setBackendLoading(false);
      setBackendError(null);
      return () => {
        active = false;
      };
    }

    setBackendLoading(true);
    setBackendError(null);

    fetchCourses()
      .then((response) => {
        if (active) {
          setBackendCourses(
            response.filter((course) => course.status.toUpperCase() === "PUBLISHED"),
          );
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setBackendError(
            error instanceof Error
              ? error.message
              : "Unable to load published courses from the server.",
          );
        }
      })
      .finally(() => {
        if (active) setBackendLoading(false);
      });

    return () => {
      active = false;
    };
  }, [token]);

  useEffect(() => {
    setQ(search.q ?? "");
  }, [search.q]);

  useEffect(() => {
    setCats(search.category ? [search.category] : []);
  }, [search.category]);

  const catalogCourses = useMemo(() => {
    const merged = new Map(localCourses.map((course) => [course.slug, course]));

    for (const backendCourse of backendCourses) {
      merged.set(backendCourse.slug, mapBackendCourse(backendCourse));
    }

    return Array.from(merged.values());
  }, [localCourses, backendCourses]);

  const categoryOptions = useMemo(
    () =>
      Array.from(
        new Set([
          ...categories.map((category) => category.name),
          ...catalogCourses.map((course) => course.category),
        ]),
      )
        .sort((a, b) => a.localeCompare(b))
        .map((name) => ({ id: name, label: name })),
    [catalogCourses],
  );

  const results = useMemo(
    () =>
      filterCourses(catalogCourses, {
        q,
        categories: cats,
        levels,
        durations,
        types,
        sort,
      }),
    [catalogCourses, q, cats, levels, durations, types, sort],
  );

  const active = cats.length + levels.length + durations.length + types.length + (q ? 1 : 0);

  const clear = () => {
    setQ("");
    setCats([]);
    setLevels([]);
    setDurations([]);
    setTypes([]);
    navigate({ search: {} });
  };

  const removeChip = (kind: "q" | "cat" | "level" | "duration" | "type", id: string) => {
    if (kind === "q") setQ("");
    if (kind === "cat") setCats((c) => c.filter((x) => x !== id));
    if (kind === "level") setLevels((c) => c.filter((x) => x !== id));
    if (kind === "duration") setDurations((c) => c.filter((x) => x !== id));
    if (kind === "type") setTypes((c) => c.filter((x) => x !== id));
  };
  const chips = [
    ...(q ? [{ kind: "q" as const, id: q, label: `"${q}"` }] : []),
    ...cats.map((id) => ({ kind: "cat" as const, id, label: id })),
    ...levels.map((id) => ({ kind: "level" as const, id, label: id })),
    ...durations.map((id) => ({
      kind: "duration" as const,
      id,
      label: durationBuckets.find((d) => d.id === id)?.label ?? id,
    })),
    ...types.map((id) => ({ kind: "type" as const, id, label: id })),
  ];
  const courseCount = (name: string) => catalogCourses.filter((c) => c.category === name).length;

  return (
    <div className="home pb-16">
      <section className="px-2 pt-2 sm:px-4 sm:pt-3">
        <div className="relative mx-auto max-w-[1400px] overflow-hidden rounded-[28px] bg-primary px-5 pb-10 pt-12 text-white sm:px-10 sm:pb-12 sm:pt-16">
          <div
            aria-hidden
            className="pointer-events-none absolute right-10 top-1/2 hidden -translate-y-1/2 rotate-6 gap-3 lg:grid lg:grid-cols-2"
          >
            <div className="pat-python h-32 w-32 rounded-[22px] shadow-lg xl:h-36 xl:w-36" />
            <div className="pat-git h-32 w-32 rounded-[22px] shadow-lg xl:h-36 xl:w-36" />
            <div className="pat-dsa h-32 w-32 rounded-[22px] shadow-lg xl:h-36 xl:w-36" />
            <div className="pat-dbms h-32 w-32 rounded-[22px] shadow-lg xl:h-36 xl:w-36" />
          </div>
          <div className="relative max-w-3xl">
            <p className="text-sm font-semibold text-white/80">
              Faculty courses and faculty-reviewed student courses
            </p>
            <h1 className="font-display mt-3 text-[clamp(40px,6vw,76px)] font-bold leading-[0.95]">
              Find your next course.
            </h1>

            <div className="mt-8 flex h-14 max-w-2xl items-center gap-2 rounded-full bg-white pl-5 pr-2 text-foreground shadow-lg focus-within:ring-4 focus-within:ring-white/40">
              <Search className="h-5 w-5 shrink-0 text-muted-foreground" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                aria-label="Search courses"
                placeholder="Search by title, category, instructor or keyword"
                className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-muted-foreground"
              />
              {q && (
                <button
                  aria-label="Clear search"
                  onClick={() => setQ("")}
                  className="grid h-10 w-10 place-items-center rounded-full hover:bg-muted"
                >
                  <X className="h-4 w-4 text-muted-foreground" />
                </button>
              )}
            </div>

            <div
              className="-mx-5 mt-6 flex gap-2 overflow-x-auto px-5 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0"
              aria-label="Quick categories"
            >
              {categoryOptions.map((o, i) => {
                const on = cats.includes(o.id);
                const n = courseCount(o.id);
                return (
                  <button
                    key={o.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setCats((c) => toggle(c, o.id))}
                    className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold transition hover:-translate-y-0.5 ${
                      on
                        ? "bg-navy text-white ring-2 ring-white"
                        : CHIP_TONES[i % CHIP_TONES.length]
                    }`}
                  >
                    {o.label}
                    {n > 0 && <span className="opacity-60"> · {n}</span>}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto grid max-w-7xl items-start gap-8 px-4 pt-10 sm:px-6 lg:grid-cols-[280px_1fr]">
        <aside
          id="filters"
          className={`${showFilters ? "block" : "hidden"} h-fit rounded-[22px] border border-border bg-card p-5 shadow-card lg:sticky lg:top-24 lg:block lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto`}
        >
          <div className="mb-1 flex items-center justify-between">
            <p className="font-display text-xl font-bold">Filters</p>
            <button
              onClick={clear}
              disabled={!active}
              className="rounded-full px-3 py-1 text-sm font-semibold text-primary hover:bg-secondary disabled:text-muted-foreground disabled:hover:bg-transparent"
            >
              Clear all
            </button>
          </div>

          <Group title="Category" options={categoryOptions} value={cats} onChange={setCats} />
          <Group
            title="Level"
            options={["Beginner", "Intermediate", "Advanced"].map((level) => ({
              id: level,
              label: level,
            }))}
            value={levels}
            onChange={setLevels}
          />
          <Group
            title="Duration"
            options={durationBuckets.map((duration) => ({
              id: duration.id,
              label: duration.label,
            }))}
            value={durations}
            onChange={setDurations}
          />
          <Group
            title="Course type"
            options={["Faculty Course", "Student Creator"].map((type) => ({
              id: type,
              label: type,
            }))}
            value={types}
            onChange={setTypes}
          />
        </aside>

        <div className="min-w-0">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-[clamp(28px,3.4vw,40px)] font-bold leading-none">
                {results.length} {results.length === 1 ? "course" : "courses"}
              </h2>
              <p className="mt-2 text-sm text-muted-foreground">
                {backendLoading
                  ? "Checking for newly published courses…"
                  : active
                    ? "Matching your filters"
                    : "Everything on the hub right now"}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setShowFilters((s) => !s)}
                aria-expanded={showFilters}
                aria-controls="filters"
                className="inline-flex h-10 items-center gap-2 rounded-full border border-border bg-card px-4 text-sm font-semibold lg:hidden"
              >
                <SlidersHorizontal className="h-4 w-4" />
                Filters{active ? ` (${active})` : ""}
              </button>

              <label className="flex items-center gap-2 text-sm text-muted-foreground">
                <span className="hidden sm:inline">Sort by</span>
                <select
                  value={sort}
                  onChange={(e) => setSort(e.target.value as SortKey)}
                  aria-label="Sort courses"
                  className="h-10 rounded-full border border-border bg-card px-4 text-sm font-semibold text-foreground"
                >
                  <option value="popular">Most Popular</option>
                  <option value="recent">Recently Added</option>
                  <option value="name">Course Name</option>
                </select>
              </label>
            </div>
          </div>

          {chips.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              {chips.map((c) => (
                <button
                  key={`${c.kind}-${c.id}`}
                  type="button"
                  onClick={() => removeChip(c.kind, c.id)}
                  aria-label={`Remove filter ${c.label}`}
                  className="inline-flex items-center gap-1.5 rounded-full bg-navy py-1.5 pl-3 pr-2 text-[13px] font-semibold text-navy-foreground hover:bg-primary"
                >
                  {c.label}
                  <X className="h-3.5 w-3.5" />
                </button>
              ))}
              <button
                type="button"
                onClick={clear}
                className="px-2 text-[13px] font-semibold text-primary hover:underline"
              >
                Clear all
              </button>
            </div>
          )}

          {backendError && (
            <p
              role="status"
              className="mt-5 rounded-2xl border border-border bg-card p-3 text-sm text-muted-foreground"
            >
              Published courses could not be refreshed from the server: {backendError}
              Existing catalogue courses are still available.
            </p>
          )}

          {results.length ? (
            <div className="mt-6 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {results.map((course) => (
                <CatalogCard key={course.slug} course={course} />
              ))}
            </div>
          ) : (
            <div className="home-dots mt-6 rounded-[22px] border border-dashed border-border bg-card p-12 text-center">
              <p className="font-display text-2xl font-bold">No courses match your filters</p>
              <p className="mt-2 text-sm text-muted-foreground">
                New courses in this area are coming soon. Try a different search.
              </p>
              <button
                onClick={clear}
                className="mt-6 inline-flex h-11 items-center rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground hover:bg-navy"
              >
                Clear filters
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
