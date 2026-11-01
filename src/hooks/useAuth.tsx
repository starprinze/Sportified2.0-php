import { createContext, useCallback, useContext, useEffect, useRef, useState, ReactNode } from "react";
import * as authApi from "@/api/auth";
import type { Session, User } from "@/api/auth";
import { fetchAccess, type OrgRole } from "@/api/access";

interface AuthCtx {
  user: User | null;
  session: Session | null;
  /** True if the user holds the global super-admin (admin) role. */
  isAdmin: boolean;
  /** Alias for isAdmin — the platform super administrator. */
  isSuperAdmin: boolean;
  /** The organization this user can manage (owned, or organizer/staff member). */
  managedOrgId: string | null;
  /** The user's role within their managed organization, if a member. */
  orgRole: OrgRole | null;
  /** True if the user can reach the control center (super admin or org manager). */
  canManage: boolean;
  loading: boolean;
  signOut: () => Promise<void>;
  refreshRole: () => Promise<void>;
}

const Ctx = createContext<AuthCtx>({
  user: null,
  session: null,
  isAdmin: false,
  isSuperAdmin: false,
  managedOrgId: null,
  orgRole: null,
  canManage: false,
  loading: true,
  signOut: async () => {},
  refreshRole: async () => {},
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [managedOrgId, setManagedOrgId] = useState<string | null>(null);
  const [orgRole, setOrgRole] = useState<OrgRole | null>(null);
  const [loading, setLoading] = useState(true);
  const userIdRef = useRef<string | null>(null);

  const fetchRole = useCallback(async (uid: string | null) => {
    const access = await fetchAccess(uid);
    setIsAdmin(access.isSuperAdmin);
    setManagedOrgId(access.managedOrgId);
    setOrgRole(access.orgRole);
  }, []);

  const refreshRole = useCallback(async () => {
    await fetchRole(userIdRef.current);
  }, [fetchRole]);

  const applySession = useCallback(
    async (sess: Session | null) => {
      setSession(sess);
      setUser(sess?.user ?? null);
      userIdRef.current = sess?.user?.id ?? null;

      if (!sess?.user) {
        setIsAdmin(false);
        setManagedOrgId(null);
        setOrgRole(null);
        setLoading(false);
        return;
      }

      setLoading(true);
      await fetchRole(sess.user.id);
      setLoading(false);
    },
    [fetchRole],
  );

  useEffect(() => {
    const unsubscribe = authApi.onAuthChange((_e, sess) => {
      setTimeout(() => {
        void applySession(sess);
      }, 0);
    });

    authApi.getSession().then((s) => {
      void applySession(s);
    });

    return unsubscribe;
  }, [applySession]);

  const signOut = async () => {
    await authApi.signOut();
  };

  const isManager = orgRole === "owner" || orgRole === "organizer" || orgRole === "staff";
  const canManage = isAdmin || isManager;

  return (
    <Ctx.Provider
      value={{
        user,
        session,
        isAdmin,
        isSuperAdmin: isAdmin,
        managedOrgId,
        orgRole,
        canManage,
        loading,
        signOut,
        refreshRole,
      }}
    >
      {children}
    </Ctx.Provider>
  );
}

export const useAuth = () => useContext(Ctx);
