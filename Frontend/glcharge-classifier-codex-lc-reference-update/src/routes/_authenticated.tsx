import { createFileRoute, Outlet, useNavigate, Link, useRouterState } from "@tanstack/react-router";
import { useEffect } from "react";
import { Loader2, LayoutDashboard, FilePlus2, BookOpen, FileBarChart2, LogOut, Landmark } from "lucide-react";
import { clearLocalSession, useAuth } from "@/lib/auth-context";
import { BRANCHES } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated")({ component: AuthLayout });

const NAV = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/entry/new", label: "New Entry", icon: FilePlus2 },
  { to: "/register", label: "Register", icon: BookOpen },
  { to: "/report", label: "Monthly Report", icon: FileBarChart2 },
] as const;

function AuthLayout() {
  const { session, user, staffProfile, updateStaffProfile, loading } = useAuth();
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  useEffect(() => {
    if (!loading && !session) navigate({ to: "/" });
  }, [loading, session, navigate]);

  if (loading || !session) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-primary" />
      </div>
    );
  }

  async function handleSignOut() {
    clearLocalSession();
    navigate({ to: "/" });
  }

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <header className="bg-primary text-primary-foreground border-b border-primary/20">
        <div className="px-4 md:px-6 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Landmark className="w-5 h-5 text-accent" />
            <span className="font-semibold tracking-tight">GL Charge Classifier</span>
          </div>
          <div className="flex items-center gap-3 text-sm">
            <span className="hidden sm:inline opacity-80">{user?.email}</span>
            <Select
              value={staffProfile.branch}
              onValueChange={(branch) => updateStaffProfile({ ...staffProfile, branch })}
            >
              <SelectTrigger className="h-8 w-[190px] bg-primary-foreground/10 border-primary-foreground/20 text-primary-foreground">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {BRANCHES.map((branch) => (
                  <SelectItem key={branch} value={branch}>{branch}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <span className="hidden sm:inline rounded-md bg-primary-foreground/10 px-2.5 py-1 text-xs font-medium capitalize">
              {staffProfile.role}
            </span>
            <Button size="sm" variant="ghost" onClick={handleSignOut}
              className="text-primary-foreground hover:bg-primary-foreground/10">
              <LogOut className="w-4 h-4 mr-1.5" />Sign Out
            </Button>
          </div>
        </div>
      </header>

      <div className="flex-1 flex">
        <aside className="hidden md:flex w-56 shrink-0 bg-sidebar border-r border-sidebar-border flex-col py-4">
          <nav className="px-2 space-y-1">
            {NAV.map((item) => {
              if (staffProfile.role !== "maker" && item.to === "/entry/new") return null;
              const active = pathname === item.to || (item.to !== "/dashboard" && pathname.startsWith(item.to));
              const Icon = item.icon;
              return (
                <Link key={item.to} to={item.to}
                  className={cn(
                    "flex items-center gap-2.5 px-3 py-2 rounded-md text-sm font-medium transition-colors",
                    active
                      ? "bg-primary text-primary-foreground"
                      : "text-sidebar-foreground hover:bg-sidebar-accent"
                  )}
                >
                  <Icon className="w-4 h-4" />{item.label}
                </Link>
              );
            })}
          </nav>
        </aside>

        <main className="flex-1 min-w-0">
          <div className="md:hidden border-b border-border bg-card overflow-x-auto">
            <nav className="flex px-2 py-2 gap-1">
              {NAV.map((item) => {
                if (staffProfile.role !== "maker" && item.to === "/entry/new") return null;
                const active = pathname === item.to || (item.to !== "/dashboard" && pathname.startsWith(item.to));
                return (
                  <Link key={item.to} to={item.to}
                    className={cn(
                      "px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap",
                      active ? "bg-primary text-primary-foreground" : "text-foreground hover:bg-muted"
                    )}>
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>
          <div className="p-4 md:p-6 max-w-7xl mx-auto">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
