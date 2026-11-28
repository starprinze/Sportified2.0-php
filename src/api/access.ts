import * as laravel from "./access.laravel";
import { NO_ACCESS, type Access, type HomeKind, type OrgRole } from "./access.types";

// What the signed-in user is allowed to manage. The server stays the real gate; this only decides which screens to show.
//

export { NO_ACCESS };
export type { Access, HomeKind, OrgRole };

const impl = () => laravel;

export const hasSuperAdminRole = (userId: string): Promise<boolean> => impl().hasSuperAdminRole(userId);
export const fetchAccess = (userId: string | null): Promise<Access> => impl().fetchAccess(userId);
/** Which experience a user lands in after signing in. */
export const fetchHomeKind = (userId: string): Promise<HomeKind> => impl().fetchHomeKind(userId);
/** Whether the signed-in user may manage an event (server-decided; used only to show controls). */
export const canManageEvent = (eventId: string): Promise<boolean> => impl().canManageEvent(eventId);
