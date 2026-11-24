// What the UI needs to know about the signed-in user, whichever backend produced it.
export interface User {
  id: string;
  email?: string;
}
export interface Session {
  user: User;
}
export type AuthEvent = string;
