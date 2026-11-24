import { supabase } from "@/integrations/supabase/client";
import { toApiError } from "./errors";
import type { AuthEvent, Session, User } from "./auth.types";

// Supabase implementation of the auth contract (see auth.ts). Retired when the Laravel backend ships.

export async function getCurrentUser(): Promise<User | null> {
  const { data } = await supabase.auth.getUser();
  return data.user ?? null;
}

export async function getSession(): Promise<Session | null> {
  const { data } = await supabase.auth.getSession();
  return data.session ?? null;
}

/** Subscribe to sign-in/sign-out/recovery events. Returns the unsubscribe function. */
export function onAuthChange(cb: (event: AuthEvent, session: Session | null) => void): () => void {
  const { data } = supabase.auth.onAuthStateChange((event, session) => cb(event, session));
  return () => data.subscription.unsubscribe();
}

export async function signInWithPassword(email: string, password: string): Promise<void> {
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw toApiError(error);
}

export async function signUp(email: string, password: string, redirectTo: string): Promise<void> {
  const { error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: redirectTo } });
  if (error) throw toApiError(error);
}

export async function signOut(): Promise<void> {
  await supabase.auth.signOut();
}

export async function requestPasswordReset(email: string, redirectTo: string): Promise<void> {
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
  if (error) throw toApiError(error);
}

export async function updatePassword(password: string): Promise<void> {
  const { error } = await supabase.auth.updateUser({ password });
  if (error) throw toApiError(error);
}

/** True/false when known; null if the check itself failed (callers must not assume either). */
export async function adminExists(): Promise<boolean | null> {
  const { data, error } = await supabase.rpc("admin_exists");
  if (error) return null;
  return !!data;
}

/** Claims the Super Admin role if none exists yet. Resolves true only if the caller became admin. */
export async function claimFirstAdmin(): Promise<boolean> {
  const { data, error } = await supabase.rpc("claim_first_admin");
  if (error) throw toApiError(error);
  return data === true;
}

/** Supabase finishes a password reset on a recovery session that the emailed link creates; no token is needed. */
export const usesResetTokens = false;
export async function resetPassword(): Promise<void> {
  throw toApiError(new Error("This backend resets passwords through a recovery session, not a token."));
}
