import * as laravel from "./auth.laravel";
import type { AuthEvent, Session, User } from "./auth.types";

// Authentication (Laravel Sanctum SPA cookie auth). The signatures below are the contract the UI depends on.

export type { AuthEvent, Session, User };

const impl = () => laravel;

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
/** Finish a password reset with the token and email from the emailed link. Laravel backend only. */
export const resetPassword = (token: string, email: string, password: string): Promise<void> => laravel.resetPassword(token, email, password);
