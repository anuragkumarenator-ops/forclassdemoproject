import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { Landmark } from "lucide-react";
import { createLocalSession } from "@/lib/auth-context";
import type { StaffRole } from "@/lib/supabase";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/")({ component: LoginPage });

function LoginPage() {
  const navigate = useNavigate();
  const { session, loading: authLoading } = useAuth();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [staffRole, setStaffRole] = useState<StaffRole>("maker");

  useEffect(() => {
    if (!authLoading && session) navigate({ to: "/dashboard" });
  }, [session, authLoading, navigate]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    createLocalSession(email || `${staffRole}@glcharge.local`, staffRole);
    navigate({ to: "/dashboard" });
  }

  function quickLogin(role: StaffRole) {
    const localEmail = role === "maker" ? "maker@glcharge.local" : "checker@glcharge.local";
    createLocalSession(localEmail, role);
    navigate({ to: "/dashboard" });
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-lg bg-primary mb-4">
            <Landmark className="w-7 h-7 text-primary-foreground" />
          </div>
          <h1 className="text-2xl font-bold text-foreground">GL Charge Classifier</h1>
          <p className="text-sm text-muted-foreground mt-1">Trade Finance GL Mapping Assistant</p>
        </div>

        <div className="bg-card border border-border rounded-lg p-6 shadow-sm">
          <h2 className="text-lg font-semibold mb-4">
            {mode === "signin" ? "Sign in to your account" : "Create your account"}
          </h2>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <Label htmlFor="email">Email</Label>
              <input
                id="email" name="email" type="email" autoComplete="email" required
                value={email} onChange={(e) => setEmail(e.target.value)}
                onInput={(e) => setEmail(e.currentTarget.value)}
                className="mt-1.5 flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-base text-foreground shadow-sm focus:outline-none focus:ring-1 focus:ring-ring"
              />
            </div>
            <div>
              <Label htmlFor="password">Password</Label>
              <input
                id="password" name="password" type="password"
                autoComplete={mode === "signin" ? "current-password" : "new-password"}
                required minLength={6}
                value={password} onChange={(e) => setPassword(e.target.value)}
                onInput={(e) => setPassword(e.currentTarget.value)}
                className="mt-1.5 flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-base text-foreground shadow-sm focus:outline-none focus:ring-1 focus:ring-ring"
              />
            </div>
            <div>
              <Label>Account Role</Label>
              <select
                value={staffRole}
                onChange={(e) => setStaffRole(e.currentTarget.value as StaffRole)}
                className="mt-1.5 flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-base text-foreground shadow-sm focus:outline-none focus:ring-1 focus:ring-ring"
              >
                <option value="maker">Maker</option>
                <option value="checker">Checker</option>
              </select>
            </div>
            <Button type="submit" className="w-full bg-primary text-primary-foreground hover:bg-primary/90">
              {mode === "signin" ? "Sign In" : "Create Account"}
            </Button>
          </form>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <Button type="button" variant="outline" onClick={() => quickLogin("maker")}>
              Enter as Maker
            </Button>
            <Button type="button" variant="outline" onClick={() => quickLogin("checker")}>
              Enter as Checker
            </Button>
          </div>
          <div className="mt-4 text-center text-sm text-muted-foreground">
            {mode === "signin" ? (
              <>Don't have an account?{" "}
                <button onClick={() => setMode("signup")} className="text-primary font-medium hover:underline">
                  Create Account
                </button>
              </>
            ) : (
              <>Already have an account?{" "}
                <button onClick={() => setMode("signin")} className="text-primary font-medium hover:underline">
                  Sign In
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
