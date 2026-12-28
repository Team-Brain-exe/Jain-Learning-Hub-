import { Link } from "@tanstack/react-router";
import { Bell } from "lucide-react";
import { markAllRead, type AppUser, type Notification } from "@/data/platform";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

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
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger
        aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`}
        className={`${triggerClassName} relative`}
      >
        <Bell className="h-4.75 w-4.75" />

        {unread > 0 && (
          <span className="absolute right-1 top-1 grid h-4.25 min-w-4.25 place-items-center rounded-full bg-destructive px-1 text-[10px] font-bold text-white">
            {unread}
          </span>
        )}
      </PopoverTrigger>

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
    </Popover>
  );
}
