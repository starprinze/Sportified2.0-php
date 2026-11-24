import { ApiError } from "./errors";
import { http, httpData, onUnauthenticated } from "./http/client";
import type { AuthEvent, Session, User } from "./auth.types";

// Laravel Sanctum SPA (cookie) implementation of the auth contract. The session lives in an HttpOnly cookie that
// JavaScript never sees; this module only remembers who the server last said is signed in.

interface MeDto {
  id: string;
  email: string;
}

type Listener = (event: AuthEvent, session: Session | null) => void;
const listeners = new Set<Listener>();
let current: Session | null = null;
let loaded = false;

const toSession = (me: MeDto): Session => ({ user: { id: me.id, email: me.email } });

function set(session: Session | null, event: AuthEvent) {
  const changed = (current?.user.id ?? null) !== (session?.user.id ?? null);
  current = session;
  loaded = true;
  if (changed || event === "SIGNED_IN") listeners.forEach((l) => l(event, current));
}

// Any 401 from the API means the session is gone (expired, logged out in another tab, account disabled).
onUnauthenticated(() => {
  if (current) set(null, "SIGNED_OUT");
});

async function fetchMe(): Promise<Session | null> {
  try {
    return toSession(await httpData<MeDto>("/me"));
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) return null;
    throw err;
  }
}

export async function getSession(): Promise<Session | null> {
  if (!loaded) {
    current = await fetchMe();
    loaded = true;
  }
  return current;
}

export async function getCurrentUser(): Promise<User | null> {
  return (await getSession())?.user ?? null;
}

export function onAuthChange(cb: Listener): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export async function signInWithPassword(email: string, password: string): Promise<void> {
  set(toSession(await httpData<MeDto>("/auth/login", { method: "POST", body: { email, password } })), "SIGNED_IN");
}

/** The server builds its own email links from FRONTEND_URL, so `redirectTo` is not used. */
export async function signUp(email: string, password: string, _redirectTo: string): Promise<void> {
  // Registering also signs the new user in (the verification email is sent either way).
  set(toSession(await httpData<MeDto>("/auth/register", { method: "POST", body: { email, password } })), "SIGNED_IN");
}

export async function signOut(): Promise<void> {
  try {
    await http("/auth/logout", { method: "POST" });
  } catch (err) {
    if (!(err instanceof ApiError && err.status === 401)) throw err; // already signed out is fine
  }
  set(null, "SIGNED_OUT");
}

export async function requestPasswordReset(email: string, _redirectTo: string): Promise<void> {
  await http("/auth/forgot-password", { method: "POST", body: { email } });
}

export async function resetPassword(token: string, email: string, password: string): Promise<void> {
  await http("/auth/reset-password", { method: "POST", body: { token, email, password } });
}

/** Signed-in password change needs the current password, which the reset-by-session contract cannot carry. */
export async function updatePassword(_password: string): Promise<void> {
  throw new ApiError("Use the reset link from your email, or change your password from your profile.", { code: "UNSUPPORTED" });
}

export async function changePassword(currentPassword: string, password: string): Promise<void> {
  await http("/me/password", { method: "PUT", body: { current_password: currentPassword, password } });
}

/** There is no public "claim the first admin": the first Super Admin is created with `php artisan sportified:make-super-admin`. */
export async function adminExists(): Promise<boolean | null> {
  return true;
}

export async function claimFirstAdmin(): Promise<boolean> {
  return false;
}

/** Test hook: forget everything this module remembers. */
export function __resetForTests() {
  current = null;
  loaded = false;
  listeners.clear();
}
