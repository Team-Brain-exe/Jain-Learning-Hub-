import { useId, useRef } from "react";
import { Link } from "@tanstack/react-router";
import { Bell } from "lucide-react";
import { markAllRead, type AppUser, type Notification } from "@/data/platform";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { FACULTY_COLLISION_PADDING, facultyFocusRing, facultySurface } from "./faculty-nav-styles";

interface NotificationsPanelProps {
  user: AppUser | null;
  notes: Notification[];
  unread: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  triggerClassName: string;
}

export function NotificationsPanel({
  user,
  notes,
  unread,
  open,
  onOpenChange,
  triggerClassName,
}: NotificationsPanelProps) {
  // Only faculty have the refined panel; other roles keep the original look and behaviour.
  const isFaculty = user?.role === "reviewer";

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger
        aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`}
        className={cn(
          triggerClassName,
          "relative",
          isFaculty && "data-[state=open]:bg-accent data-[state=open]:text-primary",
        )}
      >
        <Bell className="h-4.75 w-4.75" />

        {unread > 0 && (
          <span className="absolute right-1 top-1 grid h-4.25 min-w-4.25 place-items-center rounded-full bg-destructive px-1 text-[10px] font-bold text-white">
            {unread}
          </span>
        )}
      </PopoverTrigger>

      {isFaculty ? (
        <FacultyPanelContent
          userId={user.id}
          notes={notes}
          unread={unread}
          onClose={() => onOpenChange(false)}
        />
      ) : (
        <PopoverContent align="end" className="w-80 bg-card">
          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold">Notifications</p>

            {unread > 0 && user && (
              <button
                className="text-xs font-semibold text-primary hover:underline"
                onClick={() => markAllRead(user.id)}
              >
                Mark all read
              </button>
            )}
          </div>

          {!user && (
            <p className="mt-2 text-sm text-muted-foreground">Sign in to see your notifications.</p>
          )}

          <ul className="mt-2 max-h-72 space-y-2 overflow-y-auto">
            {notes.slice(0, 15).map((n) => (
              <li
                key={n.id}
                className={`rounded-md p-2 text-sm ${
                  n.read ? "text-muted-foreground" : "bg-secondary font-medium"
                }`}
              >
                {n.href ? (
                  <Link to={n.href} className="block" onClick={() => onOpenChange(false)}>
                    {n.text}
                  </Link>
                ) : (
                  n.text
                )}
              </li>
            ))}

            {user && !notes.length && (
              <li className="text-sm text-muted-foreground">You're all caught up.</li>
            )}
          </ul>
        </PopoverContent>
      )}
    </Popover>
  );
}

const facultyNote = "flex gap-3 rounded-xl px-3 py-2.5 text-[14px] leading-5";

function FacultyPanelContent({
  userId,
  notes,
  unread,
  onClose,
}: {
  userId: string;
  notes: Notification[];
  unread: number;
  onClose: () => void;
}) {
  const titleId = useId();
  const contentRef = useRef<HTMLDivElement>(null);

  return (
    <PopoverContent
      ref={contentRef}
      align="end"
      sideOffset={10}
      collisionPadding={FACULTY_COLLISION_PADDING}
      aria-labelledby={titleId}
      className={cn(facultySurface, "w-[min(22rem,calc(100vw-1rem))] p-2")}
    >
      <div className="flex min-h-10 items-center justify-between gap-3 px-3">
        <p id={titleId} className="text-[15px] font-bold">
          Notifications
        </p>

        {unread > 0 && (
          <button
            type="button"
            className={cn(
              facultyFocusRing,
              "-mr-2 shrink-0 rounded-lg px-2 py-1.5 text-[13px] font-semibold text-primary transition-colors hover:bg-accent",
            )}
            onClick={() => {
              markAllRead(userId);
              // This button disappears, so keep keyboard focus inside the panel.
              contentRef.current?.focus();
            }}
          >
            Mark all read
          </button>
        )}
      </div>

      <div aria-hidden className="mx-2 my-2 h-px bg-border" />

      {notes.length ? (
        <ul className="max-h-[min(20rem,60vh)] space-y-1 overflow-y-auto">
          {notes.slice(0, 15).map((n) => {
            const body = (
              <>
                <span
                  aria-hidden
                  className={cn(
                    "mt-1.5 h-2 w-2 shrink-0 rounded-full",
                    n.read ? "bg-transparent" : "bg-primary",
                  )}
                />
                <span className="min-w-0 flex-1 break-words">
                  {!n.read && <span className="sr-only">Unread: </span>}
                  {n.text}
                </span>
              </>
            );
            const tone = n.read ? "text-muted-foreground" : "bg-accent font-medium text-navy";

            return (
              <li key={n.id}>
                {n.href ? (
                  <Link
                    to={n.href}
                    onClick={onClose}
                    className={cn(
                      facultyNote,
                      facultyFocusRing,
                      tone,
                      "transition-colors",
                      n.read ? "hover:bg-accent hover:text-navy" : "hover:bg-primary/10",
                    )}
                  >
                    {body}
                  </Link>
                ) : (
                  <div className={cn(facultyNote, tone)}>{body}</div>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="px-3 py-6 text-center text-[14px] text-muted-foreground">
          You're all caught up.
        </p>
      )}
    </PopoverContent>
  );
}
