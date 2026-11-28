import { http } from "./http/client";
import type { ProfileOverview } from "./profile.types";

/** The caller's own username, points and prediction history. `userId` is ignored: the server uses the signed-in user. */
export async function fetchProfileOverview(_userId: string): Promise<ProfileOverview> {
  return (await http<{ data: ProfileOverview }>("/me/overview")).data;
}

/** Empty or blank clears the display name. */
export async function saveUsername(_userId: string, username: string): Promise<void> {
  await http("/me/profile", { method: "PATCH", body: { username: username.trim() || null } });
}
