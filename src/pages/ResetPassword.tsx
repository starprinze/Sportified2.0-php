import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { getSession, onAuthChange, resetPassword, updatePassword, usesResetTokens } from "@/api/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { toast } from "sonner";
import { CircleCheckBig } from "lucide-react";
import { AuthShell } from "@/components/AuthShell";
import { errMsg } from "@/lib/errors";

export default function ResetPassword() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  // Laravel: the emailed link carries ?token=&email= . Supabase: the link creates a recovery session instead.
  const token = params.get("token") ?? "";
  const resetEmail = params.get("email") ?? "";
  const tokenFlow = usesResetTokens();
  const [ready, setReady] = useState(tokenFlow && !!token && !!resetEmail);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (tokenFlow) return;
    const unsubscribe = onAuthChange((event, session) => {
      if ((event === "PASSWORD_RECOVERY" || event === "SIGNED_IN") && session) {
        setReady(true);
      }
    });
    // If a session already exists (link handled before listener attached)
    getSession().then((session) => {
      if (session) setReady(true);
    });
    return unsubscribe;
  }, [tokenFlow]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password !== confirm) {
      toast.error("Passwords do not match");
      return;
    }
    setLoading(true);
    try {
      if (tokenFlow) await resetPassword(token, resetEmail, password);
      else await updatePassword(password);
      setDone(true);
      toast.success("Password updated");
      setTimeout(() => navigate("/login", { replace: true }), 1800);
    } catch (err) {
      toast.error(errMsg(err, "Failed to update password"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell>
        <Card className="p-8 shadow-elevated">
          {done ? (
            <div className="text-center space-y-4">
              <div className="grid place-items-center h-14 w-14 rounded-full bg-primary/10 mx-auto">
                <CircleCheckBig className="h-7 w-7 text-primary" />
              </div>
              <h1 className="font-headline text-4xl sm:text-5xl">Password updated</h1>
              <p className="text-sm text-muted-foreground">
                Redirecting you to sign in…
              </p>
            </div>
          ) : (
            <>
              <h1 className="font-headline text-4xl sm:text-5xl mb-1">Set a new password</h1>
              <p className="text-sm text-muted-foreground mb-6">
                {ready
                  ? "Choose a strong password for your account."
                  : "Open this page from the reset link in your email to continue."}
              </p>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <Label htmlFor="password">New password</Label>
                  <Input
                    id="password"
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    disabled={!ready}
                  />
                </div>
                <div>
                  <Label htmlFor="confirm">Confirm password</Label>
                  <Input
                    id="confirm"
                    type="password"
                    required
                    minLength={6}
                    value={confirm}
                    onChange={(e) => setConfirm(e.target.value)}
                    disabled={!ready}
                  />
                </div>
                <Button
                  type="submit"
                  className="w-full"
                  disabled={loading || !ready}
                >
                  {loading ? "Updating…" : "Update password"}
                </Button>
              </form>
              <Link
                to="/login"
                className="mt-4 block text-sm text-muted-foreground hover:text-foreground text-center"
              >
                Back to sign in
              </Link>
            </>
          )}
        </Card>
    </AuthShell>
  );
}
