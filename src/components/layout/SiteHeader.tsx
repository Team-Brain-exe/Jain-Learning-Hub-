import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import {
  ArrowRight,
  CalendarDays,
  ChevronDown,
  GraduationCap,
  Menu,
  Search,
  User,
} from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { useAllCourses, usePlatform } from "@/data/platform";
import { useState } from "react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { categories } from "@/data/courses";
import { CategoryIcon } from "@/components/courses/CategoryIcon";
import { AccountMenu } from "./AccountMenu";
import { JgiLogo } from "./Brand";
import { NotificationsPanel } from "./NotificationsPanel";
import { pageChrome } from "@/lib/page-chrome";

export function SearchBox({ size = "md", initial = "" }: { size?: "md" | "lg"; initial?: string }) {
  const [q, setQ] = useState(initial);
  const navigate = useNavigate();
  const lg = size === "lg";

  return (
    <form
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        navigate({
          to: "/courses",
          search: { q: q.trim() || undefined },
        });
      }}
      className={`flex w-full items-center rounded-full border border-border bg-card transition focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20 ${
        lg ? "h-14 pl-5 pr-1.5" : "h-10 pl-4 pr-1"
      }`}
    >
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        aria-label="Search courses"
        placeholder="What do you want to learn?"
        className={`min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted-foreground ${
          lg ? "text-base" : "text-sm"
        }`}
      />

      <button
        type="submit"
        aria-label="Search"
        className={`grid place-items-center rounded-full bg-primary text-primary-foreground transition hover:bg-primary/90 ${
          lg ? "h-11 w-11" : "h-8 w-8"
        }`}
      >
        <Search className={lg ? "h-5 w-5" : "h-4 w-4"} />
      </button>
    </form>
  );
}

function HeaderBrand({ faculty = false }: { faculty?: boolean }) {
  return (
    <Link
      to="/"
      aria-label="JAIN Learning Hub, home"
      className={
        faculty
          ? "flex min-w-0 shrink items-center gap-1 rounded-xl px-1 py-1 outline-none transition-colors hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-primary/60 sm:shrink-0 sm:gap-2.5 sm:px-2"
          : "flex min-w-0 shrink items-center gap-1.5 rounded-full pl-1 pr-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:shrink-0 sm:gap-2.5 sm:pl-2 sm:pr-2"
      }
    >
      <JgiLogo
        className={faculty ? "h-6 w-12 shrink-0 sm:h-9 sm:w-20.25" : "h-6 w-13.5 sm:h-9 sm:w-20.25"}
      />

      <span aria-hidden className="hidden text-lg font-light text-navy/50 sm:inline">
        ×
      </span>

      <span
        className={
          faculty
            ? "whitespace-nowrap text-[13px] font-bold tracking-tight text-navy sm:text-[17px]"
            : "whitespace-nowrap text-sm font-bold tracking-tight text-navy sm:text-[17px]"
        }
      >
        Learning Hub
      </span>
    </Link>
  );
}

const SUBJECT_TONES = [
  "bg-[oklch(0.94_0.08_95)] text-[oklch(0.42_0.1_80)]",
  "bg-[oklch(0.93_0.07_152)] text-[oklch(0.42_0.13_152)]",
  "bg-[oklch(0.92_0.05_258)] text-primary",
  "bg-[oklch(0.91_0.06_35)] text-[oklch(0.42_0.1_35)]",
  "bg-[oklch(0.91_0.05_295)] text-[oklch(0.36_0.08_295)]",
  "bg-[oklch(0.92_0.06_200)] text-[oklch(0.38_0.08_200)]",
] as const;

const roleLinks = {
  creator: [{ to: "/creator", label: "Creator Studio" }],
  reviewer: [{ to: "/faculty/consents", label: "Upload Permissions & Consent" }],
  admin: [
    { to: "/admin", label: "Admin" },
    { to: "/faculty", label: "Review Queue" },
  ],
  learner: [],
} as const;

const drawerLinks = [
  { to: "/", label: "Home" },
  { to: "/courses", label: "Explore Courses" },
  { to: "/courses", label: "Categories", hash: "filters" },
  { to: "/my-learning", label: "My Learning" },
  { to: "/become-a-creator", label: "Become a Creator" },
  { to: "/about", label: "About Learning Hub" },
  { to: "/login", label: "Sign In" },
] as const;

function isNavMatch(pathname: string, hash: string, to: string, linkHash?: string): boolean {
  if (linkHash) {
    return pathname === to && hash === linkHash;
  }
  if (to === "/courses") {
    return pathname === "/courses" && hash !== "filters";
  }
  if (to === "/faculty/consents") {
    return pathname === "/faculty/consents" || pathname.startsWith("/faculty/consent/");
  }
  return pathname === to && !hash;
}

export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);

  const { user } = useAuth();
  const isFaculty = user?.role === "reviewer";

  const notes = usePlatform().notifications.filter((n) => n.userId === user?.id);

  const unread = notes.filter((n) => !n.read).length;
  const extra = user ? roleLinks[user.role] : [];

  const pathname = useLocation({ select: (l) => l.pathname });
  const rawHash = useLocation({ select: (l) => l.hash });
  const hash = (rawHash ?? "").replace(/^#/, "");
  const chrome = pageChrome(pathname);
  const showSearch = chrome.search;

  const allCourses = useAllCourses();

  const countIn = (name: string) => allCourses.filter((c) => c.category === name).length;

  const iconBtn = isFaculty
    ? "grid h-9 w-9 sm:h-10 sm:w-10 shrink-0 place-items-center rounded-xl text-navy/80 transition-colors hover:bg-accent hover:text-primary outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
    : "grid h-10 w-10 shrink-0 place-items-center rounded-full text-foreground/80 transition hover:bg-accent hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

  const facultyLinkClass = (active: boolean, visibility: string) =>
    `${visibility} h-10 items-center rounded-xl px-2.5 xl:px-3 text-[14px] leading-5 whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-primary/60 ${
      active
        ? "bg-primary/10 font-semibold text-navy"
        : "font-medium text-navy/85 hover:bg-accent hover:text-navy"
    }`;

  const drawerGeneralLinks = drawerLinks.filter((l) => !(user && l.to === "/login"));
  const drawerAccountLinks = [
    ...extra.map((l) => ({ ...l, to: l.to as string })),
    ...(user ? [{ to: "/certificates", label: "Certificates" }] : []),
  ];

  const primaryNav = (
    <>
      {/* Explore menu */}
      <DropdownMenu>
        <DropdownMenuTrigger
          className={
            isFaculty
              ? "group hidden h-10 items-center gap-1 rounded-xl px-2.5 xl:px-3 text-[14px] font-medium leading-5 whitespace-nowrap text-navy/85 transition-colors hover:bg-accent hover:text-navy outline-none focus-visible:ring-2 focus-visible:ring-primary/60 data-[state=open]:bg-accent data-[state=open]:text-navy md:inline-flex"
              : "group hidden items-center gap-1 rounded-full px-3 py-2 text-sm font-semibold text-foreground/80 transition hover:bg-accent hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary data-[state=open]:bg-accent md:flex"
          }
        >
          Explore
          <ChevronDown className="h-4 w-4 transition-transform duration-200 group-data-[state=open]:rotate-180" />
        </DropdownMenuTrigger>

        <DropdownMenuContent
          align="start"
          sideOffset={12}
          className="w-[min(580px,calc(100vw-2rem))] rounded-2xl border-border bg-card p-3 shadow-xl"
        >
          <DropdownMenuLabel className="flex items-center justify-between px-2 pb-3 pt-1">
            <span className="font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
              Browse by subject
            </span>

            <span className="rounded-full bg-(--color-gold) px-2.5 py-0.5 text-[11px] font-bold text-navy">
              {allCourses.length} courses
            </span>
          </DropdownMenuLabel>

          <div className="grid gap-1.5 sm:grid-cols-2">
            {categories.map((c, i) => {
              const n = countIn(c.name);
              const tone = SUBJECT_TONES[i % SUBJECT_TONES.length]!;

              return (
                <DropdownMenuItem key={c.name} asChild>
                  <Link
                    to="/courses"
                    search={{ category: c.name }}
                    className="group/item flex cursor-pointer items-center gap-3 rounded-[18px]! p-2 focus:bg-accent"
                  >
                    <span
                      className={`grid h-11 w-11 shrink-0 place-items-center rounded-[14px] transition-transform group-hover/item:-rotate-6 ${tone} ${
                        n ? "" : "opacity-60"
                      }`}
                    >
                      <CategoryIcon name={c.icon} className="h-5 w-5" />
                    </span>

                    <span className="min-w-0 flex-1">
                      <span
                        className={`block text-[15px] font-bold tracking-[-0.02em] ${
                          n ? "text-navy" : "text-navy/55"
                        }`}
                      >
                        {c.name}
                      </span>

                      {n ? (
                        <span className="block text-xs text-muted-foreground">
                          {n} {n === 1 ? "course" : "courses"}
                        </span>
                      ) : (
                        <span className="mt-0.5 inline-block rounded-full bg-muted px-2 py-px text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                          Soon
                        </span>
                      )}
                    </span>
                  </Link>
                </DropdownMenuItem>
              );
            })}

            <DropdownMenuItem asChild>
              <Link
                to="/courses"
                className="group/item flex cursor-pointer items-center justify-between gap-3 rounded-[18px]! bg-primary p-2 pl-4 text-primary-foreground focus:bg-primary"
              >
                <span>
                  <span className="block text-[15px] font-bold">View all courses</span>
                  <span className="block text-xs text-primary-foreground/75">
                    Search, filter and sort
                  </span>
                </span>

                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white text-primary">
                  <ArrowRight className="h-5 w-5" />
                </span>
              </Link>
            </DropdownMenuItem>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2">
            <DropdownMenuItem asChild>
              <Link
                to="/"
                hash="paths"
                className="flex cursor-pointer justify-center gap-2 rounded-full! bg-(--color-gold) px-4 py-3 text-sm font-semibold text-navy focus:bg-(--color-gold)"
              >
                <CalendarDays className="h-4 w-4" />
                Plan your term
              </Link>
            </DropdownMenuItem>

            <DropdownMenuItem asChild>
              <Link
                to="/become-a-creator"
                className="flex cursor-pointer justify-center gap-2 rounded-full! bg-navy px-4 py-3 text-sm font-semibold text-navy-foreground focus:bg-primary"
              >
                <GraduationCap className="h-4 w-4" />
                Teach here
              </Link>
            </DropdownMenuItem>
          </div>
        </DropdownMenuContent>
      </DropdownMenu>

      <Link
        to="/"
        hash="paths"
        aria-current={isFaculty && isNavMatch(pathname, hash, "/", "paths") ? "page" : undefined}
        className={
          isFaculty
            ? facultyLinkClass(isNavMatch(pathname, hash, "/", "paths"), "hidden lg:inline-flex")
            : "hidden rounded-full px-3 py-2 text-sm font-semibold text-foreground/80 transition hover:bg-accent hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary lg:block"
        }
      >
        Paths
      </Link>

      {isFaculty && (
        <>
          <Link
            to="/my-learning"
            aria-current={isNavMatch(pathname, hash, "/my-learning") ? "page" : undefined}
            className={facultyLinkClass(
              isNavMatch(pathname, hash, "/my-learning"),
              "hidden md:inline-flex",
            )}
          >
            My Learning
          </Link>

          <Link
            to="/become-a-creator"
            aria-current={isNavMatch(pathname, hash, "/become-a-creator") ? "page" : undefined}
            className={facultyLinkClass(
              isNavMatch(pathname, hash, "/become-a-creator"),
              "hidden lg:inline-flex",
            )}
          >
            Become a Creator
          </Link>
        </>
      )}
    </>
  );

  const rightCluster = (
    <>
      {!isFaculty && (
        /* My Learning stays in the top navigation */
        <Link
          to="/my-learning"
          className="hidden rounded-full px-3 py-2 text-sm font-semibold text-foreground/80 transition hover:bg-accent hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary md:block"
        >
          My Learning
        </Link>
      )}

      {showSearch && (
        <Link to="/courses" aria-label="Search courses" className={`${iconBtn} lg:hidden`}>
          <Search className="h-5 w-5" />
        </Link>
      )}

      {!isFaculty && (
        <Link
          to="/become-a-creator"
          className="hidden rounded-full px-3 py-2 text-sm font-semibold text-foreground/80 transition hover:bg-accent hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary md:block"
        >
          Become a Creator
        </Link>
      )}

      {showSearch && (
        <>
          <span aria-hidden className="mx-1 hidden h-6 w-px bg-border lg:block" />
          <div
            className={isFaculty ? "hidden w-40 lg:block xl:w-64" : "hidden w-60 lg:block xl:w-72"}
          >
            <SearchBox />
          </div>
        </>
      )}

      {chrome.context && (
        <span
          className={
            isFaculty
              ? "hidden h-9 items-center rounded-xl border border-border/80 bg-accent/60 px-3 text-[13px] font-semibold whitespace-nowrap text-navy sm:inline-flex"
              : "hidden h-10 items-center rounded-full bg-secondary px-4 text-sm font-semibold text-navy sm:inline-flex"
          }
        >
          {chrome.context}
        </span>
      )}

      {/* Notifications */}
      <NotificationsPanel
        user={user}
        notes={notes}
        unread={unread}
        open={notificationsOpen}
        onOpenChange={setNotificationsOpen}
        triggerClassName={iconBtn}
      />

      {/* Profile icon: navigates directly to Profile */}
      <Link
        to="/profile"
        aria-label="Open profile"
        aria-current={isFaculty && pathname === "/profile" ? "page" : undefined}
        className={
          isFaculty
            ? `grid h-9 w-9 sm:h-10 sm:w-10 shrink-0 place-items-center rounded-full border transition-colors outline-none focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:ring-offset-2 ${
                pathname === "/profile"
                  ? "border-primary/50 bg-primary/10 text-primary"
                  : "border-border bg-white text-navy hover:border-primary/40 hover:bg-accent hover:text-primary"
              }`
            : "grid h-10 w-10 shrink-0 place-items-center rounded-full border border-border bg-white text-navy transition-all duration-200 hover:border-primary/40 hover:bg-accent hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        }
      >
        <User className="h-5 w-5" strokeWidth={1.8} />
      </Link>

      {/* Six-dot account launcher */}
      <AccountMenu
        user={user}
        unread={unread}
        open={accountMenuOpen}
        onOpenChange={setAccountMenuOpen}
        onOpenUpdates={() => setNotificationsOpen(true)}
        triggerClassName={iconBtn}
      />
    </>
  );

  return (
    <header
      className={
        isFaculty
          ? "sticky top-0 z-40 border-b border-border bg-white shadow-[0_1px_3px_oklch(0.3_0.05_258/0.06)]"
          : "sticky top-0 z-40 bg-background/95 px-2 py-2 backdrop-blur-sm sm:px-4"
      }
    >
      <div
        className={
          isFaculty
            ? "mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-2.5 sm:gap-3 sm:px-5 xl:px-6"
            : "mx-auto flex h-14 w-fit max-w-full items-center gap-1.5 rounded-full border border-border bg-card px-2 shadow-sm sm:h-16 sm:gap-3 sm:px-3"
        }
      >
        {isFaculty ? (
          <>
            <div className="flex min-w-0 items-center gap-1 sm:gap-2 xl:gap-3">
              <button
                type="button"
                aria-label="Open navigation"
                onClick={() => setOpen(true)}
                className={`${iconBtn} lg:hidden`}
              >
                <Menu className="h-5 w-5" />
              </button>

              <HeaderBrand faculty />
              <nav
                aria-label="Primary navigation"
                className="hidden items-center gap-0.5 md:flex xl:gap-1"
              >
                {primaryNav}
              </nav>
            </div>

            <div className="flex shrink-0 items-center gap-0.5 sm:gap-1.5">{rightCluster}</div>
          </>
        ) : (
          <>
            {/* Mobile navigation */}
            <button
              aria-label="Open navigation"
              onClick={() => setOpen(true)}
              className={`${iconBtn} lg:hidden`}
            >
              <Menu className="h-6 w-6" />
            </button>

            <HeaderBrand />
            {primaryNav}

            <div className="flex items-center gap-1">{rightCluster}</div>
          </>
        )}
      </div>

      {/* Mobile navigation drawer */}
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent
          side="left"
          className={
            isFaculty
              ? "flex w-[min(20rem,calc(100vw-1rem))] flex-col bg-white p-0 text-navy"
              : "w-80"
          }
        >
          <SheetHeader
            className={isFaculty ? "border-b border-border px-4 py-4 text-left" : undefined}
          >
            <SheetTitle asChild>
              <div>
                <HeaderBrand faculty={isFaculty} />
              </div>
            </SheetTitle>
          </SheetHeader>

          <div className="mt-4 px-4 md:hidden">
            <SearchBox />
          </div>

          {isFaculty ? (
            <nav
              aria-label="Mobile navigation"
              className="mt-3 flex flex-1 flex-col space-y-1 overflow-y-auto px-3 pb-6"
            >
              {drawerGeneralLinks.map((l) => {
                const linkHash = "hash" in l ? l.hash : undefined;
                const active = isNavMatch(pathname, hash, l.to, linkHash);
                return (
                  <Link
                    key={l.label}
                    to={l.to as "/"}
                    {...(linkHash ? { hash: linkHash } : {})}
                    onClick={() => setOpen(false)}
                    aria-current={active ? "page" : undefined}
                    className={`flex min-h-11 items-center rounded-xl px-3.5 py-2.5 text-[15px] leading-snug transition-colors outline-none focus-visible:ring-2 focus-visible:ring-primary/60 break-words ${
                      active
                        ? "bg-primary/10 font-semibold text-navy"
                        : "font-medium text-navy/85 hover:bg-accent hover:text-navy"
                    }`}
                  >
                    {l.label}
                  </Link>
                );
              })}

              {drawerAccountLinks.length > 0 && (
                <div className="mt-3 space-y-1 border-t border-border pt-3">
                  <p className="px-3.5 pb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Faculty
                  </p>
                  {drawerAccountLinks.map((l) => {
                    const active = isNavMatch(pathname, hash, l.to);
                    return (
                      <Link
                        key={l.label}
                        to={l.to as "/"}
                        onClick={() => setOpen(false)}
                        aria-current={active ? "page" : undefined}
                        className={`flex min-h-11 items-center rounded-xl px-3.5 py-2.5 text-[15px] leading-snug transition-colors outline-none focus-visible:ring-2 focus-visible:ring-primary/60 break-words ${
                          active
                            ? "bg-primary/10 font-semibold text-navy"
                            : "font-medium text-navy/85 hover:bg-accent hover:text-navy"
                        }`}
                      >
                        {l.label}
                      </Link>
                    );
                  })}
                </div>
              )}
            </nav>
          ) : (
            <nav className="mt-4 flex flex-col px-2">
              {[...drawerGeneralLinks, ...drawerAccountLinks].map((l) => (
                <Link
                  key={l.label}
                  to={l.to as "/"}
                  {...("hash" in l ? { hash: l.hash } : {})}
                  {...(l.to === "/login" ? { search: { review: undefined } } : {})}
                  onClick={() => setOpen(false)}
                  className="rounded-full px-4 py-3 text-[15px] font-medium text-foreground transition hover:bg-accent hover:text-primary"
                  activeProps={{ className: "text-primary" }}
                  activeOptions={{ exact: true }}
                >
                  {l.label}
                </Link>
              ))}
            </nav>
          )}
        </SheetContent>
      </Sheet>
    </header>
  );
}
