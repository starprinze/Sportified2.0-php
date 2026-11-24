import { backendFor } from "./backend";
import * as laravel from "./auth.laravel";
import * as supabaseAuth from "./auth.supabase";
import type { AuthEvent, Session, User } from "./auth.types";

// Authentication. The signatures below are the contract the UI depends on; the implementation is chosen per module:
//   VITE_API_BACKEND_AUTH=laravel   (Sanctum SPA cookie auth)    default: supabase
// NOTE: role/access lookups (api/access.ts) still read Supabase until Stage 3, so switching only auth to Laravel is for
// verifying the auth flow, not for a full run of the admin screens.

export type { AuthEvent, Session, User };

const impl = () => (backendFor("auth") === "laravel" ? laravel : supabaseAuth);

export const getCurrentUser = (): Promise<User | null> => impl().getCurrentUser();
export const getSession = (): Promise<Session | null> => impl().getSession();
/** Subscribe to sign-in/sign-out/recovery events. Returns the unsubscribe function. */
export const onAuthChange = (cb: (event: AuthEvent, session: Session | null) => void): (() => void) => impl().onAuthChange(cb);
export const signInWithPassword = (email: string, password: string): Promise<void> => impl().signInWithPassword(email, password);
export const signUp = (email: string, password: string, redirectTo: string): Promise<void> => impl().signUp(email, password, redirectTo);
export const signOut = (): Promise<void> => impl().signOut();
export const requestPasswordReset = (email: string, redirectTo: string): Promise<void> => impl().requestPasswordReset(email, redirectTo);
export const updatePassword = (password: string): Promise<void> => impl().updatePassword(password);
/** True/false when known; null if the check itself failed (callers must not assume either). */
export const adminExists = (): Promise<boolean | null> => impl().adminExists();
/** Claims the Super Admin role if none exists yet. Resolves true only if the caller became admin. */
export const claimFirstAdmin = (): Promise<boolean> => impl().claimFirstAdmin();

/** True when the backend finishes a password reset with the emailed token + email (Laravel), not a recovery session. */
export const usesResetTokens = (): boolean => backendFor("auth") === "laravel";
/** Finish a password reset with the token and email from the emailed link. Laravel backend only. */
export const resetPassword = (token: string, email: string, password: string): Promise<void> => laravel.resetPassword(token, email, password);
