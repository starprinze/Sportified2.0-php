import { useEffect, useMemo, useState } from "react";
import { callAdminUsers } from "@/api/adminUsers";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { EmptyState, ErrorState, LoadingState, PageHeader, StatusChip, type ChipTone } from "@/components/system";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import {
  RefreshCw, MoreVertical, ShieldCheck, Building2, UserCog, Ban, CheckCircle2,
  KeyRound, Trash2, UserRound, ScrollText, Search, LogIn,
} from "lucide-react";
import { errMsg } from "@/lib/errors";

type PlatformRole = "super_admin" | "org_admin" | "staff" | "viewer";

interface Membership { organization_id: string; role: string; organization_name: string }
interface AdminUserRow {
  id: string;
  email: string | null;
  name: string | null;
  created_at: string;
  last_sign_in_at: string | null;
  disabled: boolean;
  is_admin: boolean;
  memberships: Membership[];
}
interface OrgOpt { id: string; name: string }
/** The union of fields the admin-users function returns across its actions. */
interface AdminResponse { users?: AdminUserRow[]; organizations?: OrgOpt[]; entries?: AuditEntry[]; action_link?: string }
interface AuditEntry {
  id: string;
  actor_email: string | null;
  action: string;
  target_email: string | null;
  organization_id: string | null;
  details: Record<string, unknown>;
  created_at: string;
}

const ROLE_META: Record<PlatformRole, { label: string; tone: ChipTone }> = {
  super_admin: { label: "Super Admin", tone: "primary" },
  org_admin: { label: "Organization Admin", tone: "warning" },
  staff: { label: "Staff", tone: "neutral" },
  viewer: { label: "Viewer", tone: "neutral" },
};

function platformRole(u: AdminUserRow): PlatformRole {
  if (u.is_admin) return "super_admin";
  if (u.memberships.some((m) => m.role === "owner" || m.role === "organizer")) return "org_admin";
  if (u.memberships.some((m) => m.role === "staff")) return "staff";
  return "viewer";
}

function primaryOrg(u: AdminUserRow): string {
  return u.memberships[0]?.organization_name ?? "—";
}

export default function AdminUsers() {
  const { user } = useAuth();
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [orgs, setOrgs] = useState<OrgOpt[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<string>("all");
  const [orgFilter, setOrgFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const [roleTarget, setRoleTarget] = useState<AdminUserRow | null>(null);
  const [roleValue, setRoleValue] = useState<PlatformRole>("viewer");
  const [roleOrg, setRoleOrg] = useState<string>("");

  const [orgTarget, setOrgTarget] = useState<AdminUserRow | null>(null);
  const [assignOrg, setAssignOrg] = useState<string>("");
  const [assignRole, setAssignRole] = useState<string>("staff");

  const [profileTarget, setProfileTarget] = useState<AdminUserRow | null>(null);
  const [showAudit, setShowAudit] = useState(false);
  const [audit, setAudit] = useState<AuditEntry[]>([]);

  const call = (payload: Record<string, unknown>) => callAdminUsers<AdminResponse>(payload);

  const load = async () => {
    setLoading(true);
    setLoadFailed(false);
    try {
      const data = await call({ action: "list", page: 1, perPage: 200 });
      setUsers(data.users ?? []);
      setOrgs(data.organizations ?? []);
      setSelected(new Set());
    } catch (e) {
      setLoadFailed(true);
      toast.error(errMsg(e, "Failed to load users"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const loadAudit = async () => {
    try {
      const data = await call({ action: "audit" });
      setAudit(data.entries ?? []);
    } catch (e) {
      toast.error(errMsg(e, "Failed to load audit log"));
    }
  };

  const run = async (payload: Record<string, unknown>, ok: string) => {
    setBusy(true);
    try {
      await call(payload);
      toast.success(ok);
      await load();
      return true;
    } catch (e) {
      toast.error(errMsg(e, "Action failed"));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (q && !(u.email ?? "").toLowerCase().includes(q) && !(u.name ?? "").toLowerCase().includes(q)) return false;
      if (roleFilter !== "all" && platformRole(u) !== roleFilter) return false;
      if (statusFilter !== "all" && (statusFilter === "disabled") !== u.disabled) return false;
      if (orgFilter !== "all" && !u.memberships.some((m) => m.organization_id === orgFilter)) return false;
      return true;
    });
  }, [users, search, roleFilter, orgFilter, statusFilter]);

  const allSelected = filtered.length > 0 && filtered.every((u) => selected.has(u.id));
  const toggleAll = () => {
    setSelected(allSelected ? new Set() : new Set(filtered.map((u) => u.id)));
  };
  const toggleOne = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const openRole = (u: AdminUserRow) => {
    setRoleTarget(u);
    setRoleValue(platformRole(u));
    setRoleOrg(u.memberships[0]?.organization_id ?? "");
  };
  const submitRole = async () => {
    if (!roleTarget) return;
    if ((roleValue === "org_admin" || roleValue === "staff") && !roleOrg) {
      return toast.error("Select an organization for this role");
    }
    const okd = await run(
      { action: "setRole", userId: roleTarget.id, role: roleValue, organizationId: roleOrg || undefined },
      "Role updated",
    );
    if (okd) setRoleTarget(null);
  };

  const openAssign = (u: AdminUserRow) => {
    setOrgTarget(u);
    setAssignOrg(orgs[0]?.id ?? "");
    setAssignRole("staff");
  };
  const submitAssign = async () => {
    if (!orgTarget || !assignOrg) return toast.error("Select an organization");
    const okd = await run(
      { action: "assignOrg", userId: orgTarget.id, organizationId: assignOrg, role: assignRole },
      "Organization assigned",
    );
    if (okd) setOrgTarget(null);
  };

  const resetPassword = (u: AdminUserRow) =>
    run({ action: "resetPassword", userId: u.id, redirectTo: `${window.location.origin}/reset-password` },
      "Password reset email sent");

  const toggleDisabled = (u: AdminUserRow) =>
    run({ action: "setDisabled", userId: u.id, disabled: !u.disabled },
      u.disabled ? "Account enabled" : "Account disabled");

  const deleteUser = (u: AdminUserRow) => {
    if (!confirm(`Delete ${u.email}? This cannot be undone.`)) return;
    run({ action: "deleteUser", userId: u.id }, "User deleted");
  };

  const impersonate = async (u: AdminUserRow) => {
    if (!confirm(`Generate a one-time sign-in link for ${u.email}?`)) return;
    setBusy(true);
    try {
      const data = await call({ action: "impersonate", userId: u.id, redirectTo: window.location.origin });
      if (data.action_link) {
        window.open(data.action_link, "_blank", "noopener");
        toast.success("Impersonation link opened in a new tab");
      } else {
        toast.error("No link returned");
      }
    } catch (e) {
      toast.error(errMsg(e, "Failed"));
    } finally {
      setBusy(false);
    }
  };

  const bulk = async (action: "disable" | "enable" | "viewer") => {
    const ids = [...selected];
    if (!ids.length) return;
    if (!confirm(`Apply "${action}" to ${ids.length} user(s)?`)) return;
    setBusy(true);
    try {
      for (const id of ids) {
        if (action === "viewer") await call({ action: "setRole", userId: id, role: "viewer" });
        else await call({ action: "setDisabled", userId: id, disabled: action === "disable" });
      }
      toast.success("Bulk action complete");
      await load();
    } catch (e) {
      toast.error(errMsg(e, "Bulk action failed"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-6xl space-y-6">
      <PageHeader
        kicker="Super Admin"
        title="Users and access"
        description="Manage platform roles, organization access and account status."
        className="mb-0 sm:mb-0"
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              aria-pressed={showAudit}
              onClick={() => {
                const next = !showAudit;
                setShowAudit(next);
                if (next) loadAudit();
              }}
              className="gap-2"
            >
              <ScrollText className="h-4 w-4" aria-hidden /> Audit log
            </Button>
            <Button variant="outline" size="sm" onClick={load} disabled={loading} className="gap-2">
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin motion-reduce:animate-none" : ""}`} aria-hidden /> Refresh
            </Button>
          </>
        }
      />

      {showAudit ? (
        <section aria-labelledby="audit-title" className="overflow-hidden border border-border bg-card">
          <div className="flex items-center gap-2 border-b border-border p-4">
            <ScrollText className="h-4 w-4 text-primary" aria-hidden />
            <h2 id="audit-title" className="font-headline text-2xl">Role and permission audit log</h2>
          </div>
          {audit.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">No changes recorded yet.</p>
          ) : (
            <Table scrollLabel="Audit log">
              <TableHeader>
                <TableRow>
                  <TableHead>When</TableHead>
                  <TableHead>Actor</TableHead>
                  <TableHead>Action</TableHead>
                  <TableHead>Target</TableHead>
                  <TableHead>Details</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {audit.map((a) => (
                  <TableRow key={a.id}>
                    <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                      {new Date(a.created_at).toLocaleString()}
                    </TableCell>
                    <TableCell className="text-sm">{a.actor_email ?? "—"}</TableCell>
                    <TableCell><StatusChip>{a.action}</StatusChip></TableCell>
                    <TableCell className="text-sm">{a.target_email ?? "—"}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {a.details && Object.keys(a.details).length ? JSON.stringify(a.details) : "—"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </section>
      ) : (
        <>
          {/* Filters */}
          <div className="flex flex-wrap items-end gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input
                className="pl-8"
                aria-label="Search users by name or email"
                placeholder="Search name or email…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <Select value={roleFilter} onValueChange={setRoleFilter}>
              <SelectTrigger className="w-[170px]" aria-label="Filter by role"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All roles</SelectItem>
                <SelectItem value="super_admin">Super Admin</SelectItem>
                <SelectItem value="org_admin">Organization Admin</SelectItem>
                <SelectItem value="staff">Staff</SelectItem>
                <SelectItem value="viewer">Viewer</SelectItem>
              </SelectContent>
            </Select>
            <Select value={orgFilter} onValueChange={setOrgFilter}>
              <SelectTrigger className="w-[170px]" aria-label="Filter by organization"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All organizations</SelectItem>
                {orgs.map((o) => <SelectItem key={o.id} value={o.id}>{o.name}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-[140px]" aria-label="Filter by status"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All status</SelectItem>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="disabled">Disabled</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Bulk actions */}
          {selected.size > 0 && (
            <div role="region" aria-label="Bulk actions" className="flex flex-wrap items-center gap-3 border border-border bg-card p-3">
              <span className="text-sm font-medium">{selected.size} selected</span>
              <Button size="sm" variant="outline" disabled={busy} onClick={() => bulk("disable")}>
                <Ban className="h-4 w-4 mr-1" /> Disable
              </Button>
              <Button size="sm" variant="outline" disabled={busy} onClick={() => bulk("enable")}>
                <CheckCircle2 className="h-4 w-4 mr-1" /> Enable
              </Button>
              <Button size="sm" variant="outline" disabled={busy} onClick={() => bulk("viewer")}>
                <UserRound className="h-4 w-4 mr-1" /> Set as Viewer
              </Button>
            </div>
          )}

          {loading && users.length === 0 ? (
            <LoadingState rows={4} label="Loading users" />
          ) : loadFailed && users.length === 0 ? (
            <ErrorState title="Could not load users" description="Check your connection and try again." onRetry={load} />
          ) : filtered.length === 0 ? (
            <EmptyState
              icon={<UserRound className="h-8 w-8" aria-hidden />}
              title={users.length === 0 ? "No users yet" : "No users match"}
              description={users.length === 0 ? "Accounts appear here as people sign up." : "Try a different search or clear a filter."}
            />
          ) : (
            <div className="overflow-hidden border border-border bg-card">
            <Table scrollLabel="Users">
              <TableHeader>
                <TableRow>
                  <TableHead className="w-8">
                    <Checkbox checked={allSelected} onCheckedChange={toggleAll} aria-label="Select all" />
                  </TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead className="hidden md:table-cell">Organization</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="hidden lg:table-cell">Last Active</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(
                  filtered.map((u) => {
                    const role = platformRole(u);
                    const meta = ROLE_META[role];
                    const isSelf = u.id === user?.id;
                    return (
                      <TableRow key={u.id}>
                        <TableCell>
                          <Checkbox
                            checked={selected.has(u.id)}
                            onCheckedChange={() => toggleOne(u.id)}
                            aria-label={`Select ${u.email ?? "user"}`}
                          />
                        </TableCell>
                        <TableCell className="font-medium">{u.name ?? "—"}</TableCell>
                        <TableCell className="text-sm">{u.email ?? "—"}{isSelf && <span className="text-xs text-muted-foreground"> (you)</span>}</TableCell>
                        <TableCell className="hidden text-sm text-muted-foreground md:table-cell">{primaryOrg(u)}</TableCell>
                        <TableCell><StatusChip tone={meta.tone}>{meta.label}</StatusChip></TableCell>
                        <TableCell>
                          {u.disabled
                            ? <StatusChip className="border-destructive/50 text-destructive">Disabled</StatusChip>
                            : <StatusChip tone="success">Active</StatusChip>}
                        </TableCell>
                        <TableCell className="hidden whitespace-nowrap text-sm text-muted-foreground lg:table-cell">
                          {u.last_sign_in_at ? new Date(u.last_sign_in_at).toLocaleDateString() : "Never"}
                        </TableCell>
                        <TableCell className="text-right">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon" className="h-8 w-8" disabled={busy} aria-label={`Actions for ${u.email ?? "user"}`}>
                                <MoreVertical className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-52">
                              <DropdownMenuLabel>{u.email}</DropdownMenuLabel>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem onClick={() => setProfileTarget(u)}>
                                <UserRound className="h-4 w-4 mr-2" /> View Profile
                              </DropdownMenuItem>
                              <DropdownMenuItem onClick={() => openRole(u)}>
                                <UserCog className="h-4 w-4 mr-2" /> Change Role
                              </DropdownMenuItem>
                              <DropdownMenuItem onClick={() => openAssign(u)}>
                                <Building2 className="h-4 w-4 mr-2" /> Assign Organization
                              </DropdownMenuItem>
                              <DropdownMenuItem onClick={() => toggleDisabled(u)} disabled={isSelf}>
                                {u.disabled
                                  ? <><CheckCircle2 className="h-4 w-4 mr-2" /> Enable Account</>
                                  : <><Ban className="h-4 w-4 mr-2" /> Disable Account</>}
                              </DropdownMenuItem>
                              <DropdownMenuItem onClick={() => resetPassword(u)}>
                                <KeyRound className="h-4 w-4 mr-2" /> Reset Password
                              </DropdownMenuItem>
                              <DropdownMenuItem onClick={() => impersonate(u)} disabled={isSelf}>
                                <LogIn className="h-4 w-4 mr-2" /> Impersonate User
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                className="text-destructive"
                                onClick={() => deleteUser(u)}
                                disabled={isSelf}
                              >
                                <Trash2 className="h-4 w-4 mr-2" /> Delete User
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
            </div>
          )}
        </>
      )}

      {/* Change Role dialog */}
      <Dialog open={!!roleTarget} onOpenChange={(o) => !o && setRoleTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Change role</DialogTitle>
            <DialogDescription>{roleTarget?.email}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label htmlFor="role-select">Platform role</Label>
              <Select value={roleValue} onValueChange={(v) => setRoleValue(v as PlatformRole)}>
                <SelectTrigger id="role-select"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="super_admin">Super Admin</SelectItem>
                  <SelectItem value="org_admin">Organization Admin</SelectItem>
                  <SelectItem value="staff">Staff</SelectItem>
                  <SelectItem value="viewer">Viewer</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {(roleValue === "org_admin" || roleValue === "staff") && (
              <div>
                <Label htmlFor="role-org">Organization</Label>
                <Select value={roleOrg} onValueChange={setRoleOrg}>
                  <SelectTrigger id="role-org"><SelectValue placeholder="Select organization" /></SelectTrigger>
                  <SelectContent>
                    {orgs.map((o) => <SelectItem key={o.id} value={o.id}>{o.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            )}
            {roleValue === "super_admin" && (
              <p className="text-xs text-muted-foreground flex items-center gap-1">
                <ShieldCheck className="h-3.5 w-3.5" /> Full platform-wide access to every organization and setting.
              </p>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRoleTarget(null)}>Cancel</Button>
            <Button onClick={submitRole} disabled={busy}>Save role</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Assign Organization dialog */}
      <Dialog open={!!orgTarget} onOpenChange={(o) => !o && setOrgTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Assign organization</DialogTitle>
            <DialogDescription>{orgTarget?.email}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label htmlFor="assign-org">Organization</Label>
              <Select value={assignOrg} onValueChange={setAssignOrg}>
                <SelectTrigger id="assign-org"><SelectValue placeholder="Select organization" /></SelectTrigger>
                <SelectContent>
                  {orgs.map((o) => <SelectItem key={o.id} value={o.id}>{o.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor="assign-role">Membership role</Label>
              <Select value={assignRole} onValueChange={setAssignRole}>
                <SelectTrigger id="assign-role"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="organizer">Organizer</SelectItem>
                  <SelectItem value="staff">Staff</SelectItem>
                  <SelectItem value="referee">Referee</SelectItem>
                  <SelectItem value="media">Media</SelectItem>
                  <SelectItem value="volunteer">Volunteer</SelectItem>
                  <SelectItem value="viewer">Viewer</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOrgTarget(null)}>Cancel</Button>
            <Button onClick={submitAssign} disabled={busy}>Assign</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* View Profile dialog */}
      <Dialog open={!!profileTarget} onOpenChange={(o) => !o && setProfileTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{profileTarget?.name ?? profileTarget?.email}</DialogTitle>
            <DialogDescription>{profileTarget?.email}</DialogDescription>
          </DialogHeader>
          {profileTarget && (
            <div className="space-y-3 text-sm">
              <div className="flex justify-between"><span className="text-muted-foreground">Role</span>
                <StatusChip tone={ROLE_META[platformRole(profileTarget)].tone}>{ROLE_META[platformRole(profileTarget)].label}</StatusChip>
              </div>
              <div className="flex justify-between"><span className="text-muted-foreground">Status</span>
                <span>{profileTarget.disabled ? "Disabled" : "Active"}</span>
              </div>
              <div className="flex justify-between"><span className="text-muted-foreground">Joined</span>
                <span>{new Date(profileTarget.created_at).toLocaleDateString()}</span>
              </div>
              <div className="flex justify-between"><span className="text-muted-foreground">Last active</span>
                <span>{profileTarget.last_sign_in_at ? new Date(profileTarget.last_sign_in_at).toLocaleString() : "Never"}</span>
              </div>
              <div>
                <span className="text-muted-foreground">Organizations</span>
                {profileTarget.memberships.length === 0 ? (
                  <p className="text-muted-foreground mt-1">None</p>
                ) : (
                  <ul className="mt-1 space-y-1">
                    {profileTarget.memberships.map((m) => (
                      <li key={m.organization_id} className="flex items-center justify-between">
                        <span>{m.organization_name}</span>
                        <StatusChip className="capitalize">{m.role}</StatusChip>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
