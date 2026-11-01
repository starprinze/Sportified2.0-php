import { vi } from "vitest";
import type { ReactNode } from "react";
import { MemoryRouter } from "react-router-dom";
import { ThemeProvider } from "@/hooks/useTheme";
import { TooltipProvider } from "@/components/ui/tooltip";

export type AuthState = {
  user: { email: string } | null; isSuperAdmin: boolean; canManage: boolean; orgRole: "owner" | "staff" | "viewer" | null;
  loading: boolean; signOut: () => Promise<void>;
};
export const guest = (): AuthState => ({ user: null, isSuperAdmin: false, canManage: false, orgRole: null, loading: false, signOut: vi.fn(async () => {}) });
export const member = (): AuthState => ({ ...guest(), user: { email: "fan@example.com" } });
export const organizer = (): AuthState => ({ ...member(), canManage: true, orgRole: "owner" });
export const staff = (): AuthState => ({ ...organizer(), orgRole: "staff" });
export const superAdmin = (): AuthState => ({ ...organizer(), isSuperAdmin: true, user: { email: "root@example.com" } });

export function Providers({ children, path = "/" }: { children: ReactNode; path?: string }) {
  return (
    <ThemeProvider>
      <TooltipProvider>
        <MemoryRouter initialEntries={[path]}>{children}</MemoryRouter>
      </TooltipProvider>
    </ThemeProvider>
  );
}
