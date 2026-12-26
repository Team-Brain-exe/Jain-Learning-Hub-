import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import { ArrowRight, Bell, CalendarDays, ChevronDown, CircleHelp, GraduationCap, Menu, Search, User } from "lucide-react";
import { useAuth, signOut } from "@/hooks/use-auth";
import { markAllRead, useAllCourses, usePlatform } from "@/data/platform";
import { useEffect, useState } from "react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { categories } from "@/data/courses";
import { CategoryIcon } from "@/components/courses/CategoryIcon";
import { JgiLogo } from "./Brand";
import { pageChrome } from "@/lib/page-chrome";

export function SearchBox({ size = "md", initial = "" }: { size?: "md" | "lg"; initial?: string }) {
  const [q, setQ] = useState(initial);
  const navigate = useNavigate();
  const lg = size === "lg";
  return (
    <form
      role="search"
      onSubmit={(e) => { e.preventDefault(); navigate({ to: "/courses", search: { q: q.trim() || undefined } }); }}
      className={`flex w-full items-center rounded-full border border-border bg-card transition focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20 ${lg ? "h-14 pl-5 pr-1.5" : "h-10 pl-4 pr-1"}`}
    >
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        aria-label="Search courses"
        placeholder="What do you want to learn?"
        className={`min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted-foreground ${lg ? "text-base" : "text-sm"}`}
      />
      <button type="submit" aria-label="Search" className={`grid place-items-center rounded-full bg-primary text-primary-foreground transition hover:bg-primary/90 ${lg ? "h-11 w-11" : "h-8 w-8"}`}>
        <Search className={lg ? "h-5 w-5" : "h-4 w-4"} />
      </button>
    </form>
  );
}

function HeaderBrand() {
  return (
    // Co-brand: the JAIN lockup (which already carries the JAIN wordmark) × Learning Hub.
    <Link to="/" aria-label="JAIN × Learning Hub, home" className="flex min-w-0 shrink items-center gap-1.5 rounded-full pl-1 pr-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:shrink-0 sm:gap-2.5 sm:pl-2 sm:pr-2">
      <JgiLogo className="h-6 w-[54px] sm:h-9 sm:w-[81px]" />
      <span aria-hidden className="hidden text-lg font-light text-navy/50 sm:inline">×</span>
      <span className="whitespace-nowrap text-sm font-bold tracking-tight text-navy sm:text-[17px]">Learning Hub</span>
    </Link>
  );
}

/** Homepage accent pairs (tile background + ink) for the subject icons in the Explore menu. */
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
  admin: [{ to: "/admin", label: "Admin" }, { to: "/faculty", label: "Review Queue" }],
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

export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const { user } = useAuth();
  const notes = usePlatform().notifications.filter((n) => n.userId === user?.id);
  const unread = notes.filter((n) => !n.read).length;
  const extra = user ? roleLinks[user.role] : [];
  const pathname = useLocation({ select: (l) => l.pathname });
  // Per-page header: search where it helps, a workspace label in Creator Studio / Faculty review / Admin.
  const chrome = pageChrome(pathname);
  const showSearch = chrome.search;
  const allCourses = useAllCourses();
  const countIn = (name: string) => allCourses.filter((c) => c.category === name).length;
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  const iconBtn = "grid h-10 w-10 place-items-center rounded-full text-foreground/80 transition hover:bg-accent hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";
  return (
    <header className={`sticky top-0 z-40 px-2 pt-2 transition-colors sm:px-4 sm:pt-3 ${scrolled ? "bg-linear-to-b from-background from-60% to-transparent" : ""}`}>
      <div
        className={`mx-auto flex h-14 items-center gap-1.5 rounded-full border bg-card pl-1.5 pr-1.5 w-fit max-w-full transition-[box-shadow,border-color] duration-300 sm:h-16 sm:gap-3 sm:pl-2 ${scrolled
          ? "border-border shadow-[0_10px_30px_oklch(0.3_0.05_258/0.14)]"
          : "border-border/70 shadow-[0_2px_10px_oklch(0.3_0.05_258/0.06)]"
          }`}
      >
        {/* the drawer only adds links the bar hides on small screens; at lg+ everything is already in the bar */}
        <button aria-label="Open menu" onClick={() => setOpen(true)} className={`${iconBtn} lg:hidden`}><Menu className="h-6 w-6" /></button>
        <HeaderBrand />
        <DropdownMenu>
          <DropdownMenuTrigger className="group hidden items-center gap-1 rounded-full px-3 py-2 text-sm font-semibold text-foreground/80 transition hover:bg-accent hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary data-[state=open]:bg-accent data-[state=open]:text-primary md:flex">
            Explore <ChevronDown className="h-4 w-4 transition-transform duration-200 group-data-[state=open]:rotate-180" />
          </DropdownMenuTrigger>
          {/* a two-column panel: each subject with its icon tile and a real course count */}
          <DropdownMenuContent align="start" sideOffset={12} className="w-[min(580px,calc(100vw-2rem))] rounded-[26px] border-border p-3 shadow-[0_24px_60px_oklch(0.3_0.05_258/0.18)]">
            <DropdownMenuLabel className="flex items-center justify-between px-2 pb-3 pt-1">
              <span className="font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground">Browse by subject</span>
              <span className="rounded-full bg-(--color-gold) px-2.5 py-0.5 text-[11px] font-bold text-navy">{allCourses.length} courses</span>
            </DropdownMenuLabel>
            <div className="grid gap-1.5 sm:grid-cols-2">
              {categories.map((c, i) => {
                const n = countIn(c.name);
                const tone = SUBJECT_TONES[i % SUBJECT_TONES.length]!;
                return (
                  <DropdownMenuItem key={c.name} asChild>
                    <Link to="/courses" search={{ category: c.name }} className="group/item cursor-pointer items-center gap-3 rounded-[18px]! p-2 focus:bg-[oklch(0.96_0.025_258)]">
                      <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-[14px] transition-transform group-hover/item:-rotate-6 group-focus/item:-rotate-6 ${tone} ${n ? "" : "opacity-60"}`}>
                        <CategoryIcon name={c.icon} className="h-5 w-5" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className={`block text-[15px] font-bold tracking-[-0.02em] ${n ? "text-navy" : "text-navy/55"}`} style={{ fontFamily: '"Inter Tight", var(--font-sans)' }}>{c.name}</span>
                        {n ? (
                          <span className="block text-xs text-muted-foreground">{`${n} ${n === 1 ? "course" : "courses"}`}</span>
                        ) : (
                          <span className="mt-0.5 inline-block rounded-full bg-muted px-2 py-px text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Soon</span>
                        )}
                      </span>
                    </Link>
                  </DropdownMenuItem>
                );
              })}
              {/* fills the last cell so the grid stays even */}
              <DropdownMenuItem asChild>
                <Link to="/courses" className="group/item cursor-pointer items-center justify-between gap-3 rounded-[18px]! bg-primary p-2 pl-4 text-primary-foreground focus:bg-navy focus:text-navy-foreground">
                  <span className="min-w-0">
                    <span className="block text-[15px] font-bold tracking-[-0.02em]" style={{ fontFamily: '"Inter Tight", var(--font-sans)' }}>View all courses</span>
                    <span className="block text-xs text-primary-foreground/75">Search, filter and sort</span>
                  </span>
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white text-primary transition-transform group-hover/item:translate-x-0.5">
                    <ArrowRight className="h-5 w-5" />
                  </span>
                </Link>
              </DropdownMenuItem>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <DropdownMenuItem asChild>
                <Link to="/" hash="paths" className="cursor-pointer justify-center gap-2 rounded-full! bg-(--color-gold) px-4 py-3 text-sm font-semibold text-navy focus:bg-(--color-gold) focus:text-navy focus:brightness-95">
                  <CalendarDays className="h-4 w-4" /> Plan your term
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link to="/become-a-creator" className="cursor-pointer justify-center gap-2 rounded-full! bg-navy px-4 py-3 text-sm font-semibold text-navy-foreground focus:bg-primary focus:text-primary-foreground">
                  <GraduationCap className="h-4 w-4" /> Teach here
                </Link>
              </DropdownMenuItem>
            </div>
          </DropdownMenuContent>
        </DropdownMenu>
        <Link to="/" hash="paths" className="-ml-1 hidden rounded-full px-3 py-2 text-sm font-semibold text-foreground/80 transition hover:bg-accent hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary lg:block">
          Paths
        </Link>
        <div className="flex items-center gap-1">
          <Link to="/my-learning" className="hidden rounded-full px-3 py-2 text-sm font-semibold text-foreground/80 transition hover:bg-accent hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary md:block">My Learning</Link>
          {showSearch && <Link to="/courses" aria-label="Search" className={`${iconBtn} lg:hidden`}><Search className="h-5 w-5" /></Link>}
          <Link
            to="/become-a-creator"
            className="hidden rounded-full px-3 py-2 text-sm font-semibold text-foreground/80 transition hover:bg-accent hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary md:block"
          >
            Become a Creator
          </Link>
          <div className="flex items-center gap-0.5 rounded-full bg-secondary/70 p-0.5">
            <Link to="/about" hash="help" aria-label="Help" className={`${iconBtn} hidden h-9 w-9 hover:bg-card sm:grid`}><CircleHelp className="h-[18px] w-[18px]" /></Link>
            <Popover>
              <PopoverTrigger aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`} className={`${iconBtn} relative h-9 w-9 hover:bg-card data-[state=open]:bg-card data-[state=open]:text-primary`}>
                <Bell className="h-[18px] w-[18px]" />
                {unread > 0 && <span className="absolute -right-0.5 -top-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground ring-2 ring-card">{unread}</span>}
              </PopoverTrigger>
              <PopoverContent align="end" className="w-80">
                <div className="flex items-center justify-between"><p className="text-sm font-semibold">Notifications</p>{unread > 0 && user && <button className="text-xs font-semibold text-primary" onClick={() => markAllRead(user.id)}>Mark all read</button>}</div>
                {!user && <p className="mt-2 text-sm text-muted-foreground">Sign in to see your notifications.</p>}
                <ul className="mt-2 max-h-72 space-y-2 overflow-y-auto">
                  {notes.slice(0, 15).map((n) => (
                    <li key={n.id} className={`rounded-md p-2 text-sm ${n.read ? "text-muted-foreground" : "bg-secondary font-medium"}`}>
                      {n.href ? <Link to={n.href} className="block">{n.text}</Link> : n.text}
                    </li>
                  ))}
                  {user && !notes.length && <li className="text-sm text-muted-foreground">You're all caught up.</li>}
                </ul>
              </PopoverContent>
            </Popover>
          </div>
          {showSearch && (
            <>
              <span aria-hidden className="mx-1 hidden h-6 w-px bg-border lg:block" />
              <div className="hidden w-60 lg:block xl:w-72"><SearchBox /></div>
            </>
          )}
          {chrome.context && (
            <>
              <span aria-hidden className="mx-1 hidden h-6 w-px bg-border sm:block" />
              <span className="hidden h-10 items-center rounded-full bg-secondary px-4 text-sm font-semibold text-navy sm:inline-flex">{chrome.context}</span>
            </>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger aria-label="Account" className="ml-0.5 grid h-10 w-10 place-items-center rounded-full bg-navy text-navy-foreground transition hover:bg-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:h-11 sm:w-11"><User className="h-4 w-4" /></DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              {user ? (
                <>
                  <DropdownMenuLabel>{user.name}<span className="block text-xs font-normal capitalize text-muted-foreground">{user.role}</span></DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  {extra.map((l) => <DropdownMenuItem key={l.to} asChild><Link to={l.to} className="cursor-pointer font-semibold text-primary">{l.label}</Link></DropdownMenuItem>)}
                  <DropdownMenuItem asChild><Link to="/my-learning" className="cursor-pointer">My Learning</Link></DropdownMenuItem>
                  <DropdownMenuItem asChild><Link to="/certificates" className="cursor-pointer">Certificates</Link></DropdownMenuItem>
                  <DropdownMenuItem asChild><Link to="/profile" className="cursor-pointer">Profile</Link></DropdownMenuItem>
                  <DropdownMenuItem asChild><Link to="/login" search={{ review: undefined }} className="cursor-pointer">Switch demo account</Link></DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={() => signOut()} className="cursor-pointer">Sign out</DropdownMenuItem>
                </>
              ) : (
                <>
                  <DropdownMenuItem asChild><Link to="/login" search={{ review: undefined }} className="cursor-pointer">Sign in</Link></DropdownMenuItem>
                  <DropdownMenuItem asChild><Link to="/my-learning" className="cursor-pointer">My Learning</Link></DropdownMenuItem>
                  <DropdownMenuItem asChild><Link to="/become-a-creator" className="cursor-pointer">Become a Creator</Link></DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="left" className="w-80">
          <SheetHeader><SheetTitle asChild><div><HeaderBrand /></div></SheetTitle></SheetHeader>
          <div className="mt-4 px-4 md:hidden"><SearchBox /></div>
          <nav className="mt-4 flex flex-col px-2">
            {[...drawerLinks.filter((l) => !(user && l.to === "/login")), ...extra.map((l) => ({ ...l, to: l.to as string })), ...(user ? [{ to: "/certificates", label: "Certificates" }] : [])].map((l) => (
              <Link
                key={l.label}
                to={l.to as "/"}
                {..."hash" in l ? { hash: l.hash } : {}}
                onClick={() => setOpen(false)}
                className="rounded-full px-4 py-3 text-[15px] font-medium text-foreground transition hover:bg-accent hover:text-primary"
                activeProps={{ className: "text-primary" }}
                activeOptions={{ exact: true }}
              >
                {l.label}
              </Link>
            ))}
          </nav>
        </SheetContent>
      </Sheet>
    </header>
  );
}
