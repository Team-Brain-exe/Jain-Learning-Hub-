import { Link } from "@tanstack/react-router";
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

interface AccountMenuProps {
  user: AppUser | null;
  unread: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onOpenUpdates: () => void;
  triggerClassName: string;
}

const menuItemClass =
  "flex cursor-pointer items-center gap-3 rounded-lg px-3 py-3 text-sm font-medium text-foreground outline-none transition-colors hover:bg-accent focus:bg-accent focus:text-primary";

export function AccountMenu({
  user,
  unread,
  open,
  onOpenChange,
  onOpenUpdates,
  triggerClassName,
}: AccountMenuProps) {
  return (
    <DropdownMenu open={open} onOpenChange={onOpenChange}>
      <DropdownMenuTrigger aria-label="Open account menu" className={`${triggerClassName} ml-0.5`}>
        <Grip className="h-5 w-5" strokeWidth={2.2} />
      </DropdownMenuTrigger>

      <DropdownMenuContent
        align="end"
        sideOffset={10}
        className="w-72 rounded-xl border border-border bg-card p-2 text-foreground shadow-xl"
      >
        {user ? (
          <>
            <DropdownMenuLabel className="px-3 py-3">
              <span className="block text-sm font-bold text-foreground">{user.name}</span>
              <span className="mt-1 block text-xs font-normal capitalize text-muted-foreground">
                {user.role}
              </span>
            </DropdownMenuLabel>

            <DropdownMenuSeparator />

            {user.role === "reviewer" && (
              <DropdownMenuItem asChild className={menuItemClass}>
                <Link to="/faculty/consents" onClick={() => onOpenChange(false)}>
                  <ShieldCheck className="h-5 w-5 text-muted-foreground" />
                  Upload Permissions & Consent
                </Link>
              </DropdownMenuItem>
            )}

            {user.role === "admin" && (
              <DropdownMenuItem asChild className={menuItemClass}>
                <Link to="/admin" onClick={() => onOpenChange(false)}>
                  <ShieldCheck className="h-5 w-5 text-muted-foreground" />
                  Admin dashboard
                </Link>
              </DropdownMenuItem>
            )}

            {user.role === "creator" && (
              <DropdownMenuItem asChild className={menuItemClass}>
                <Link to="/creator" onClick={() => onOpenChange(false)}>
                  <GraduationCap className="h-5 w-5 text-muted-foreground" />
                  Creator Studio
                </Link>
              </DropdownMenuItem>
            )}

            <DropdownMenuItem asChild className={menuItemClass}>
              <Link to="/certificates" onClick={() => onOpenChange(false)}>
                <Award className="h-5 w-5 text-muted-foreground" />
                Certificates
              </Link>
            </DropdownMenuItem>

            <DropdownMenuItem
              className={menuItemClass}
              onSelect={() => {
                onOpenChange(false);
                onOpenUpdates();
              }}
            >
              <Bell className="h-5 w-5 text-muted-foreground" />
              Updates
              {unread > 0 && (
                <span className="ml-auto rounded-full bg-primary px-2 py-0.5 text-xs font-semibold text-primary-foreground">
                  {unread}
                </span>
              )}
            </DropdownMenuItem>

            <DropdownMenuItem
              disabled
              className="flex items-center gap-3 rounded-lg px-3 py-3 text-sm"
            >
              <Settings className="h-5 w-5" />
              Settings
              <span className="ml-auto text-xs text-muted-foreground">Coming soon</span>
            </DropdownMenuItem>

            <DropdownMenuItem asChild className={menuItemClass}>
              <Link to="/about" hash="help" onClick={() => onOpenChange(false)}>
                <CircleHelp className="h-5 w-5 text-muted-foreground" />
                Help Centre
              </Link>
            </DropdownMenuItem>

            <DropdownMenuSeparator />

            <DropdownMenuItem
              onSelect={() => signOut()}
              className="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-3 text-sm font-medium text-destructive outline-none transition-colors hover:bg-destructive/10 focus:bg-destructive/10"
            >
              <LogOut className="h-5 w-5" />
              Log out
            </DropdownMenuItem>
          </>
        ) : (
          <>
            <DropdownMenuItem asChild className={menuItemClass}>
              <Link to="/login" search={{ review: undefined }}>
                <User className="h-5 w-5" />
                Sign in
              </Link>
            </DropdownMenuItem>

            <DropdownMenuItem asChild className={menuItemClass}>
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
