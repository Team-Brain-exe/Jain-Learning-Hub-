import { useRef } from "react";
import { Link, useLocation } from "@tanstack/react-router";
import {
  Award,
  Bell,
  CircleHelp,
  GraduationCap,
  Grip,
  LogOut,
  Settings,
  ShieldCheck,
  User,
} from "lucide-react";
import type { AppUser } from "@/data/platform";
import { signOut } from "@/hooks/use-auth";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { FACULTY_COLLISION_PADDING, facultyFocusRing, facultySurface } from "./faculty-nav-styles";

interface AccountMenuProps {
  user: AppUser | null;
  unread: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onOpenUpdates: () => void;
  triggerClassName: string;
}

const defaultStyles = {
  trigger: "",
  content: "w-72 rounded-xl border border-border bg-card p-2 text-foreground shadow-xl",
  item: "flex cursor-pointer items-center gap-3 rounded-lg px-3 py-3 text-sm font-medium text-foreground outline-none transition-colors hover:bg-accent focus:bg-accent focus:text-primary",
  icon: "h-5 w-5 text-muted-foreground",
  separator: "",
  disabled: "flex items-center gap-3 rounded-lg px-3 py-3 text-sm",
  logout:
    "flex cursor-pointer items-center gap-3 rounded-lg px-3 py-3 text-sm font-medium text-destructive outline-none transition-colors hover:bg-destructive/10 focus:bg-destructive/10",
};

const facultyRow =
  "flex min-h-11 items-center gap-3 rounded-xl px-3 py-2.5 text-[14px] font-medium leading-5 transition-colors [&>svg]:size-[18px]";

const facultyStyles: typeof defaultStyles = {
  trigger: "data-[state=open]:bg-accent data-[state=open]:text-primary",
  content: cn(facultySurface, "w-[min(19rem,calc(100vw-1rem))] p-2"),
  item: cn(
    facultyRow,
    facultyFocusRing,
    "cursor-pointer text-navy focus:bg-accent focus:text-navy",
    "aria-[current=page]:bg-primary/10 aria-[current=page]:font-semibold",
  ),
  icon: "text-navy/70 in-aria-[current=page]:text-navy",
  separator: "mx-2 my-2 bg-border",
  disabled: cn(facultyRow, "text-navy"),
  logout: cn(
    facultyRow,
    facultyFocusRing,
    "cursor-pointer text-[oklch(0.5_0.17_27)] focus:bg-destructive/5 focus:text-[oklch(0.5_0.17_27)]",
  ),
};

export function AccountMenu({
  user,
  unread,
  open,
  onOpenChange,
  onOpenUpdates,
  triggerClassName,
}: AccountMenuProps) {
  const pathname = useLocation({ select: (l) => l.pathname });
  const hash = useLocation({ select: (l) => l.hash });
  const openUpdatesOnClose = useRef(false);

  // Only faculty have the refined menu; other roles keep the original look and behaviour.
  const isFaculty = user?.role === "reviewer";
  const styles = isFaculty ? facultyStyles : defaultStyles;
  const current = (active: boolean) =>
    isFaculty && active ? { "aria-current": "page" as const } : {};

  return (
    <DropdownMenu open={open} onOpenChange={onOpenChange}>
      <DropdownMenuTrigger
        aria-label="Open account menu"
        className={cn(triggerClassName, "ml-0.5", styles.trigger)}
      >
        <Grip className="h-5 w-5" strokeWidth={2.2} />
      </DropdownMenuTrigger>

      <DropdownMenuContent
        align="end"
        sideOffset={10}
        className={styles.content}
        {...(isFaculty ? { collisionPadding: FACULTY_COLLISION_PADDING } : {})}
        onCloseAutoFocus={(e) => {
          if (!openUpdatesOnClose.current) return;
          // Returning focus to the trigger would dismiss the panel as it opens.
          openUpdatesOnClose.current = false;
          e.preventDefault();
          onOpenUpdates();
        }}
      >
        {user ? (
          <>
            <DropdownMenuLabel className="px-3 py-3">
              <span
                className={cn(
                  "block text-sm font-bold text-foreground",
                  isFaculty && "break-words text-[15px] text-navy",
                )}
              >
                {user.name}
              </span>
              <span className="mt-1 block text-xs font-normal capitalize text-muted-foreground">
                {isFaculty ? "Faculty" : user.role}
              </span>
            </DropdownMenuLabel>

            <DropdownMenuSeparator className={styles.separator} />

            {user.role === "reviewer" && (
              <DropdownMenuItem asChild className={styles.item}>
                <Link
                  to="/faculty/consents"
                  onClick={() => onOpenChange(false)}
                  {...current(/^\/faculty\/consents?(\/|$)/.test(pathname))}
                >
                  <ShieldCheck className={styles.icon} />
                  Upload Permissions & Consent
                </Link>
              </DropdownMenuItem>
            )}

            {user.role === "admin" && (
              <DropdownMenuItem asChild className={styles.item}>
                <Link to="/admin" onClick={() => onOpenChange(false)}>
                  <ShieldCheck className={styles.icon} />
                  Admin dashboard
                </Link>
              </DropdownMenuItem>
            )}

            {user.role === "creator" && (
              <DropdownMenuItem asChild className={styles.item}>
                <Link to="/creator" onClick={() => onOpenChange(false)}>
                  <GraduationCap className={styles.icon} />
                  Creator Studio
                </Link>
              </DropdownMenuItem>
            )}

            <DropdownMenuItem asChild className={styles.item}>
              <Link
                to="/certificates"
                onClick={() => onOpenChange(false)}
                {...current(/^\/certificates(\/|$)/.test(pathname))}
              >
                <Award className={styles.icon} />
                Certificates
              </Link>
            </DropdownMenuItem>

            <DropdownMenuItem
              className={styles.item}
              onSelect={() => {
                if (isFaculty) {
                  openUpdatesOnClose.current = true;
                  return;
                }
                onOpenChange(false);
                onOpenUpdates();
              }}
            >
              <Bell className={styles.icon} />
              Updates
              {unread > 0 && (
                <span className="ml-auto rounded-full bg-primary px-2 py-0.5 text-xs font-semibold text-primary-foreground">
                  {unread}
                </span>
              )}
            </DropdownMenuItem>

            <DropdownMenuItem disabled className={styles.disabled}>
              <Settings className="h-5 w-5" />
              Settings
              <span className="ml-auto text-xs text-muted-foreground">Coming soon</span>
            </DropdownMenuItem>

            <DropdownMenuItem asChild className={styles.item}>
              <Link
                to="/about"
                hash="help"
                onClick={() => onOpenChange(false)}
                {...(isFaculty ? { activeOptions: { includeHash: true } } : {})}
                {...current(/^\/about\/?$/.test(pathname) && hash === "help")}
              >
                <CircleHelp className={styles.icon} />
                Help Centre
              </Link>
            </DropdownMenuItem>

            <DropdownMenuSeparator className={styles.separator} />

            <DropdownMenuItem onSelect={() => signOut()} className={styles.logout}>
              <LogOut className="h-5 w-5" />
              Log out
            </DropdownMenuItem>
          </>
        ) : (
          <>
            <DropdownMenuItem asChild className={styles.item}>
              <Link to="/login" search={{ review: undefined }}>
                <User className="h-5 w-5" />
                Sign in
              </Link>
            </DropdownMenuItem>

            <DropdownMenuItem asChild className={styles.item}>
              <Link to="/become-a-creator">
                <GraduationCap className="h-5 w-5" />
                Become a Creator
              </Link>
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
