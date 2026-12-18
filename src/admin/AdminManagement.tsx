import { useEffect, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { Search, Shield, UserRound } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { supabase } from "@/integrations/supabase/client";
import { useAdminAuth } from "./AdminAuth";
import { adminAction, messageForError, type AdminStudent } from "./api";
import AdminRegistrationApprovals from "./AdminRegistrationApprovals";
import CollegeDirectoryAdmin from "./CollegeDirectoryAdmin";

function PanelHeading({ title, description }: { title: string; description: string }) {
  return <div><p className="text-sm text-muted-foreground">{description}</p><h2 className="mt-1 text-2xl font-semibold tracking-tight">{title}</h2></div>;
}

function notifyError(error: unknown) {
  toast.error(messageForError(error));
}

type AdminRoleUser = { id: string; email: string; displayName: string; phoneNumber: string; role: "admin" | "moderator"; isActive: boolean };

export function AdminSettings() {
  const queryClient = useQueryClient();
  const { user } = useAdminAuth();
  const [displayName, setDisplayName] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [roleEmail, setRoleEmail] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  const [editingAdmin, setEditingAdmin] = useState<AdminRoleUser | null>(null);
  const [adminDisplayName, setAdminDisplayName] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [adminPhone, setAdminPhone] = useState("");
  const [savingAdmin, setSavingAdmin] = useState(false);
  const [notifications, setNotifications] = useState({ announcements: true, reports: true, weeklySummary: false });
  const { data: profile } = useQuery({ queryKey: ["admin-profile", user?.id], enabled: !!user?.id, queryFn: async () => { const { data, error } = await supabase.from("profiles").select("*").eq("id", user!.id).maybeSingle(); if (error) throw error; return data; } });
  const { data: appSettings } = useQuery({ queryKey: ["admin-app-settings"], queryFn: async () => { const { data, error } = await supabase.from("app_settings").select("settings").eq("id", 1).single(); if (error) throw error; return data.settings as Record<string, unknown>; } });
  const { data: roleUsers = [], isLoading: rolesLoading } = useQuery({ queryKey: ["admin-role-users"], queryFn: async () => { const result = await adminAction<{ users: AdminRoleUser[] }>("roles-list"); return result.users; } });
  useEffect(() => { if (profile) setDisplayName(profile.display_name); }, [profile]);
  useEffect(() => { if (appSettings?.notifications && typeof appSettings.notifications === "object") setNotifications({ announcements: Boolean((appSettings.notifications as unknown as Record<string, unknown>).announcements), reports: Boolean((appSettings.notifications as unknown as Record<string, unknown>).reports), weeklySummary: Boolean((appSettings.notifications as unknown as Record<string, unknown>).weeklySummary) }); }, [appSettings]);

  const saveProfile = async (event: FormEvent) => {
    event.preventDefault();
    if (!user || savingProfile) return;
    setSavingProfile(true);
    const { error } = await supabase.from("profiles").upsert({ id: user.id, display_name: displayName.trim(), updated_at: new Date().toISOString() });
    if (error) notifyError(error); else { toast.success("Admin profile saved."); await queryClient.invalidateQueries({ queryKey: ["admin-profile", user.id] }); }
    setSavingProfile(false);
  };
  const changePassword = async (event: FormEvent) => {
    event.preventDefault();
    if (!currentPassword || newPassword.length < 8) { toast.error("Enter your current password and a new password with at least 8 characters."); return; }
    const { error } = await supabase.auth.updateUser({ password: newPassword, current_password: currentPassword });
    if (error) notifyError(error); else { toast.success("Password updated."); setCurrentPassword(""); setNewPassword(""); }
  };
  const saveNotifications = async () => {
    const { error } = await supabase.from("app_settings").update({ settings: { ...(appSettings ?? {}), notifications }, updated_by: user?.id ?? null, updated_at: new Date().toISOString() }).eq("id", 1);
    if (error) notifyError(error); else toast.success("Notification preferences saved.");
  };
  const removeRole = async (email: string) => {
    if (!window.confirm(`Remove portal access from ${email}?`)) return;
    try { await adminAction("set-role", { email, role: null }); toast.success("Portal role removed."); await queryClient.invalidateQueries({ queryKey: ["admin-role-users"] }); }
    catch (error) { notifyError(error); }
  };
  const removeRoleFromForm = async (event: FormEvent) => {
    event.preventDefault();
    if (!roleEmail.trim()) return;
    await removeRole(roleEmail.trim());
    setRoleEmail("");
  };
  const editAdmin = (item: AdminRoleUser) => {
    setEditingAdmin(item);
    setAdminDisplayName(item.displayName);
    setAdminEmail(item.email);
    setAdminPhone(item.phoneNumber);
  };
  const saveAdminDetails = async (event: FormEvent) => {
    event.preventDefault();
    if (!editingAdmin || savingAdmin) return;
    setSavingAdmin(true);
    try {
      await adminAction("update-user", { userId: editingAdmin.id, displayName: adminDisplayName.trim(), email: adminEmail.trim(), phoneNumber: adminPhone.trim() || null });
      toast.success("Administrator details saved. A changed email may require confirmation.");
      setEditingAdmin(null);
      await queryClient.invalidateQueries({ queryKey: ["admin-role-users"] });
    } catch (error) {
      notifyError(error);
    } finally {
      setSavingAdmin(false);
    }
  };
  const toggleAdminStatus = async (item: AdminRoleUser) => {
    try {
      await adminAction("update-user", { userId: item.id, isActive: !item.isActive });
      toast.success(item.isActive ? "Administrator account deactivated." : "Administrator account activated.");
      await queryClient.invalidateQueries({ queryKey: ["admin-role-users"] });
    } catch (error) {
      notifyError(error);
    }
  };

  return (
    <div className="space-y-6">
      <PanelHeading title="Admin settings" description="Manage your account, access roles, and workspace notifications." />
      <div className="grid gap-5 xl:grid-cols-2">
        <Card className="border-border/70 shadow-none"><CardHeader><CardTitle className="text-base">Administrator profile</CardTitle><CardDescription>Account email: {user?.email || "—"}</CardDescription></CardHeader><CardContent><form onSubmit={saveProfile} className="space-y-4"><div className="space-y-2"><Label htmlFor="admin-display-name">Display name</Label><Input id="admin-display-name" maxLength={100} value={displayName} onChange={(event) => setDisplayName(event.target.value)} placeholder="Your name" /></div><Button type="submit" disabled={savingProfile}>{savingProfile ? "Saving…" : "Save profile"}</Button></form></CardContent></Card>
        <Card className="border-border/70 shadow-none"><CardHeader><CardTitle className="text-base">Change password</CardTitle><CardDescription>Your current password is required to update it.</CardDescription></CardHeader><CardContent><form onSubmit={changePassword} className="space-y-4"><div className="space-y-2"><Label htmlFor="current-password">Current password</Label><Input id="current-password" type="password" autoComplete="current-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} /></div><div className="space-y-2"><Label htmlFor="new-password">New password</Label><Input id="new-password" type="password" minLength={8} autoComplete="new-password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} /></div><Button type="submit">Update password</Button></form></CardContent></Card>
      </div>

      <Card className="border-border/70 shadow-none"><CardHeader><CardTitle className="flex items-center gap-2 text-base"><Shield className="size-4 text-primary" />Admin roles and permissions</CardTitle><CardDescription>Administrator access is required for all remaining management pages.</CardDescription></CardHeader><CardContent className="space-y-5">
        <form onSubmit={(event) => void removeRoleFromForm(event)} className="flex flex-col gap-3 sm:flex-row"><Input type="email" required value={roleEmail} onChange={(event) => setRoleEmail(event.target.value)} placeholder="Existing account email" aria-label="Account email to remove portal access from" /><Button type="submit" variant="outline">Remove portal access</Button></form>
        <p className="text-xs leading-5 text-muted-foreground">New administrators must use an approved email invitation; direct role assignment is disabled.</p>
        {rolesLoading ? <div className="h-16 animate-pulse rounded-lg bg-muted/60" /> : roleUsers.length === 0 ? <p className="rounded-lg border border-dashed p-5 text-center text-sm text-muted-foreground">No admin or moderator accounts are assigned.</p> : <div className="divide-y rounded-xl border">{roleUsers.map((item) => <div key={`${item.id}-${item.role}`} className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0"><p className="text-sm font-medium">{item.displayName || item.email}</p><p className="break-all text-xs text-muted-foreground">{item.email} · {item.role}</p><span className={`mt-1 inline-block rounded-full px-2.5 py-1 text-xs ${item.isActive ? "bg-primary/10 text-primary" : "bg-destructive/10 text-destructive"}`}>{item.isActive ? "Active" : "Deactivated"}</span></div><div className="flex flex-wrap gap-2">{item.role === "admin" && <><Button size="sm" variant="outline" onClick={() => editAdmin(item)}>Edit details</Button><Button size="sm" variant="outline" disabled={item.id === user?.id} onClick={() => void toggleAdminStatus(item)}>{item.isActive ? "Deactivate" : "Activate"}</Button></>}<Button size="sm" variant="ghost" disabled={item.id === user?.id} onClick={() => void removeRole(item.email)}>Remove access</Button>{item.id === user?.id && <span className="self-center text-xs text-muted-foreground">Current account</span>}</div></div>)}</div>}
      </CardContent></Card>

      {editingAdmin && <Card className="border-border/70 shadow-none"><CardHeader><CardTitle className="text-base">Edit administrator details</CardTitle><CardDescription>Changes are saved to the administrator’s profile and Auth account. Email updates may need confirmation.</CardDescription></CardHeader><CardContent><form onSubmit={(event) => void saveAdminDetails(event)} className="grid gap-4 sm:grid-cols-2"><div className="space-y-2"><Label htmlFor="managed-admin-name">Full Name</Label><Input id="managed-admin-name" required minLength={2} maxLength={100} value={adminDisplayName} onChange={(event) => setAdminDisplayName(event.target.value)} /></div><div className="space-y-2"><Label htmlFor="managed-admin-email">Email Address</Label><Input id="managed-admin-email" type="email" required maxLength={254} value={adminEmail} onChange={(event) => setAdminEmail(event.target.value)} /></div><div className="space-y-2 sm:col-span-2"><Label htmlFor="managed-admin-phone">Mobile Number</Label><Input id="managed-admin-phone" type="tel" inputMode="tel" maxLength={40} value={adminPhone} onChange={(event) => setAdminPhone(event.target.value)} /></div><div className="flex flex-wrap gap-2 sm:col-span-2"><Button type="submit" disabled={savingAdmin}>{savingAdmin ? "Saving…" : "Save administrator details"}</Button><Button type="button" variant="outline" onClick={() => setEditingAdmin(null)}>Cancel</Button></div></form></CardContent></Card>}

      <AdminRegistrationApprovals />

      <CollegeDirectoryAdmin />

      <Card className="border-border/70 shadow-none"><CardHeader><CardTitle className="text-base">Notification preferences</CardTitle><CardDescription>Choose which categories should be enabled for future admin notifications.</CardDescription></CardHeader><CardContent className="space-y-3">
        {(["announcements", "reports", "weeklySummary"] as const).map((key) => <label key={key} className="flex items-center justify-between gap-3 rounded-lg border p-3 text-sm"><span>{key === "weeklySummary" ? "Weekly activity summary" : key === "reports" ? "Student reports and feedback" : "Announcement publishing"}</span><input type="checkbox" checked={notifications[key]} onChange={(event) => setNotifications((current) => ({ ...current, [key]: event.target.checked }))} className="size-4 accent-primary" /></label>)}
        <Button variant="outline" onClick={() => void saveNotifications()}>Save notification settings</Button>
      </CardContent></Card>
    </div>
  );
}

export function AdminStudents() {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const search = searchParams.get("q") ?? "";
  const status = searchParams.get("status") ?? "all";
  const sort = searchParams.get("sort") ?? "newest";
  const page = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);
  const [searchInput, setSearchInput] = useState(search);
  const [selected, setSelected] = useState<AdminStudent | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [email, setEmail] = useState("");
  const [saving, setSaving] = useState(false);
  const { data, isLoading, error } = useQuery({ queryKey: ["admin-students", search, status, sort, page], queryFn: () => adminAction<{ students: AdminStudent[]; total: number; pages: number }>("list-users", { search, status, sort, page, pageSize: 25 }) });
  const { data: activity = [] } = useQuery({ queryKey: ["admin-student-activity", selected?.id], enabled: !!selected?.id, queryFn: async () => { const { data, error } = await supabase.from("student_activity_events").select("activity_type,subject_id,occurred_at").eq("profile_id", selected!.id).order("occurred_at", { ascending: false }).limit(25); if (error) throw error; return data; } });
  const setParam = (key: string, value: string) => setSearchParams((current) => { const next = new URLSearchParams(current); if (value) next.set(key, value); else next.delete(key); if (key !== "page") next.delete("page"); return next; });
  const edit = (row: AdminStudent) => { setSelected(row); setDisplayName(row.displayName); setAvatarUrl(row.avatarUrl ?? ""); setEmail(row.email); };
  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!selected || saving) return;
    setSaving(true);
    try { await adminAction("update-user", { userId: selected.id, displayName: displayName.trim(), avatarUrl: avatarUrl.trim() || null, email: email.trim() }); toast.success("Student details updated."); setSelected(null); await queryClient.invalidateQueries({ queryKey: ["admin-students"] }); }
    catch (error) { notifyError(error); }
    finally { setSaving(false); }
  };
  const toggleStatus = async (student: AdminStudent) => {
    try { await adminAction("update-user", { userId: student.id, isActive: !student.isActive }); toast.success(student.isActive ? "Student account deactivated." : "Student account activated."); await queryClient.invalidateQueries({ queryKey: ["admin-students"] }); await queryClient.invalidateQueries({ queryKey: ["admin-dashboard-stats"] }); }
    catch (error) { notifyError(error); }
  };

  return (
    <div className="space-y-6">
      <PanelHeading title="Student management" description="Search accounts, update student details, and control account access." />
      <Card className="border-border/70 shadow-none"><CardContent className="flex flex-wrap items-end gap-3 p-4">
        <form onSubmit={(event) => { event.preventDefault(); setParam("q", searchInput.trim()); }} className="flex min-w-[240px] flex-1 gap-2"><Input value={searchInput} onChange={(event) => setSearchInput(event.target.value)} placeholder="Search name or email" aria-label="Search students by name or email" /><Button type="submit" variant="outline" aria-label="Search students"><Search className="size-4" /></Button></form>
        <select aria-label="Filter student account status" value={status} onChange={(event) => setParam("status", event.target.value)} className="h-10 rounded-md border border-input bg-background px-3 text-sm"><option value="all">All account statuses</option><option value="active">Active</option><option value="inactive">Deactivated</option></select>
        <select aria-label="Sort students" value={sort} onChange={(event) => setParam("sort", event.target.value)} className="h-10 rounded-md border border-input bg-background px-3 text-sm"><option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="name">Name A–Z</option><option value="recent">Recently active</option></select>
      </CardContent></Card>
      <Card className="border-border/70 shadow-none"><CardHeader><CardTitle className="text-base">Registered students</CardTitle><CardDescription>{data?.total ?? 0} matching accounts · recruiter and administrator accounts are managed separately</CardDescription></CardHeader><CardContent>
        {isLoading ? <div className="h-40 animate-pulse rounded-lg bg-muted/60" /> : error ? <p className="text-sm text-destructive">Student list could not be loaded: {messageForError(error)}</p> : !data?.students.length ? <div className="rounded-xl border border-dashed p-10 text-center"><UserRound className="mx-auto size-6 text-muted-foreground" /><p className="mt-3 font-medium">No student accounts found</p><p className="mt-1 text-sm text-muted-foreground">New student accounts will appear here after registration.</p></div> : <Table><TableHeader><TableRow><TableHead>Student</TableHead><TableHead>Status</TableHead><TableHead>Last sign-in</TableHead><TableHead>Registered</TableHead><TableHead className="text-right">Actions</TableHead></TableRow></TableHeader><TableBody>{data.students.map((student) => <TableRow key={student.id}><TableCell><button className="text-left" onClick={() => edit(student)}><span className="block font-medium hover:text-primary">{student.displayName || "Unnamed student"}</span><span className="mt-1 block text-xs text-muted-foreground">{student.email}</span></button></TableCell><TableCell><span className={`rounded-full px-2.5 py-1 text-xs ${student.isActive ? "bg-primary/10 text-primary" : "bg-destructive/10 text-destructive"}`}>{student.isActive ? "Active" : "Deactivated"}</span></TableCell><TableCell className="text-xs text-muted-foreground">{student.lastSignInAt ? new Date(student.lastSignInAt).toLocaleDateString() : "Never"}</TableCell><TableCell className="text-xs text-muted-foreground">{new Date(student.createdAt).toLocaleDateString()}</TableCell><TableCell><div className="flex justify-end gap-2"><Button size="sm" variant="outline" onClick={() => edit(student)}>Details</Button><Button size="sm" variant={student.isActive ? "ghost" : "default"} onClick={() => void toggleStatus(student)}>{student.isActive ? "Deactivate" : "Activate"}</Button></div></TableCell></TableRow>)}</TableBody></Table>}
        {data && data.pages > 1 && <div className="mt-4 flex items-center justify-between border-t pt-4 text-sm"><span className="text-muted-foreground">Page {page} of {data.pages}</span><div className="flex gap-2"><Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setParam("page", String(page - 1))}>Previous</Button><Button size="sm" variant="outline" disabled={page >= data.pages} onClick={() => setParam("page", String(page + 1))}>Next</Button></div></div>}
      </CardContent></Card>
      {selected && <div className="grid gap-5 xl:grid-cols-2"><Card className="border-border/70 shadow-none"><CardHeader><CardTitle className="text-base">Student details</CardTitle><CardDescription>Account created {new Date(selected.createdAt).toLocaleString()} · Age {selected.age ?? "not provided"}</CardDescription><div className="grid gap-2 rounded-lg bg-muted/30 p-3 text-xs sm:grid-cols-2"><p><span className="font-medium">Phone:</span> {selected.phoneNumber || "Not provided"}</p><p><span className="font-medium">College:</span> {selected.collegeName || "Not provided"}</p><p><span className="font-medium">Degree:</span> {selected.degree || "Not provided"}</p><p><span className="font-medium">Department:</span> {selected.department || "Not provided"}</p><p><span className="font-medium">Graduation:</span> {selected.graduationYear ?? "Not provided"}</p><p><span className="font-medium">Location:</span> {selected.currentLocation || "Not provided"}</p><div className="sm:col-span-2"><span className="font-medium">Student self-assessed skills:</span> {selected.skills.length ? selected.skills.map((skill) => `${skill.name} ${skill.selfAssessedPercentage}%`).join(" · ") : "None added"}</div></div></CardHeader><CardContent><form onSubmit={save} className="space-y-4"><div className="space-y-2"><Label htmlFor="student-display-name">Display name</Label><Input id="student-display-name" maxLength={100} value={displayName} onChange={(event) => setDisplayName(event.target.value)} /></div><div className="space-y-2"><Label htmlFor="student-avatar-url">Avatar image URL</Label><Input id="student-avatar-url" type="url" maxLength={2048} value={avatarUrl} onChange={(event) => setAvatarUrl(event.target.value)} placeholder="https://…" /></div><div className="space-y-2"><Label htmlFor="student-email">Email</Label><Input id="student-email" type="email" required value={email} onChange={(event) => setEmail(event.target.value)} /></div><div className="flex gap-2"><Button type="submit" disabled={saving}>{saving ? "Saving…" : "Save changes"}</Button><Button type="button" variant="outline" onClick={() => setSelected(null)}>Close</Button></div></form></CardContent></Card><Card className="border-border/70 shadow-none"><CardHeader><CardTitle className="text-base">Recent student activity</CardTitle><CardDescription>Only recorded signed-in learning events are listed.</CardDescription></CardHeader><CardContent>{activity.length ? <div className="space-y-2">{activity.map((item, index) => <div key={`${item.occurred_at}-${index}`} className="flex justify-between gap-3 rounded-lg bg-muted/30 p-3 text-sm"><span className="capitalize">{item.activity_type.replace(/_/g, " ")}</span><span className="text-xs text-muted-foreground">{new Date(item.occurred_at).toLocaleString()}</span></div>)}</div> : <p className="rounded-lg border border-dashed p-5 text-sm text-muted-foreground">No student activity has been recorded for this account.</p>}</CardContent></Card></div>}
    </div>
  );
}