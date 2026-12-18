import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Mail, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { supabase } from "@/integrations/supabase/client";
import { useAdminAuth } from "./AdminAuth";

const approvedEmailSchema = z.string().trim().email("Enter a valid email address.").max(254, "Email address is too long.");

export default function AdminRegistrationApprovals() {
  const queryClient = useQueryClient();
  const { user } = useAdminAuth();
  const [email, setEmail] = useState("");
  const [saving, setSaving] = useState(false);
  const [invitingId, setInvitingId] = useState<string | null>(null);
  const approvalsQuery = useQuery({
    queryKey: ["admin-registration-approvals"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("admin_registration_approvals")
        .select("id,email,status,created_at,invited_at,registered_at")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const addEmail = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user || saving) return;
    const parsed = approvedEmailSchema.safeParse(email);
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Enter a valid email address.");
      return;
    }
    setSaving(true);
    const { error } = await supabase.from("admin_registration_approvals").insert({ email: parsed.data.toLowerCase(), approved_by: user.id });
    if (error) {
      toast.error(error.code === "23505" ? "This email is already on the approval list." : "The email could not be approved. Please try again.");
    } else {
      setEmail("");
      toast.success("Email approved. Send its invitation from the list when ready.");
      await queryClient.invalidateQueries({ queryKey: ["admin-registration-approvals"] });
    }
    setSaving(false);
  };

  const sendInvitation = async (id: string, approvedEmail: string) => {
    if (!user || invitingId) return;
    setInvitingId(id);
    try {
      const { data, error } = await supabase.functions.invoke("admin-register", { body: { email: approvedEmail } });
      if (error || data?.error) throw error ?? new Error(String(data.error));
      toast.success(`Administrator invitation sent to ${approvedEmail}.`);
      await queryClient.invalidateQueries({ queryKey: ["admin-registration-approvals"] });
    } catch (sendError) {
      const response = (sendError as { context?: Response })?.context;
      const payload = response ? await response.clone().json().catch(() => null) as { error?: unknown } | null : null;
      toast.error(typeof payload?.error === "string" ? payload.error : "The invitation could not be sent. Check the approval and existing account, then try again.");
    } finally {
      setInvitingId(null);
    }
  };

  const removeEmail = async (id: string, approvedEmail: string, status: string) => {
    const question = status === "invited" ? `Revoke the administrator invitation for ${approvedEmail}?` : `Remove the pending administrator approval for ${approvedEmail}?`;
    if (!window.confirm(question)) return;
    const { data, error } = await supabase.from("admin_registration_approvals").delete().eq("id", id).in("status", ["pending", "invited"]).select("id").maybeSingle();
    if (error) {
      toast.error("The approval could not be removed. Please try again.");
      return;
    }
    toast[data ? "success" : "info"](data ? "Pending approval removed." : "This approval has already been used or removed.");
    await queryClient.invalidateQueries({ queryKey: ["admin-registration-approvals"] });
  };

  return (
    <Card className="border-border/70 shadow-none">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base"><Mail className="size-4 text-primary" aria-hidden="true" />Pre-approved administrator emails</CardTitle>
        <CardDescription>Approve an address, send its secure email invitation, and revoke it any time before registration is completed. Administrator access is granted only after the invitee confirms and completes setup.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <form onSubmit={(event) => void addEmail(event)} className="flex flex-col gap-3 sm:flex-row">
          <Input type="email" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} placeholder="new-admin@school.edu" aria-label="Email to pre-approve for admin registration" />
          <Button type="submit" disabled={saving || !user} className="shrink-0">{saving ? "Approving…" : "Approve email"}</Button>
        </form>

        {approvalsQuery.isLoading ? <div role="status" className="h-20 animate-pulse rounded-lg bg-muted/50" /> : approvalsQuery.error ? <p role="alert" className="text-sm text-destructive">The approval list could not be loaded. Refresh and try again.</p> : !approvalsQuery.data?.length ? <p className="rounded-lg border border-dashed p-5 text-center text-sm text-muted-foreground">No administrator emails are pre-approved.</p> : (
          <div className="overflow-x-auto rounded-xl border">
            <Table>
              <TableHeader><TableRow><TableHead>Email</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Action</TableHead></TableRow></TableHeader>
              <TableBody>{approvalsQuery.data.map((approval) => (
                <TableRow key={approval.id}>
                  <TableCell className="min-w-[210px] font-medium">{approval.email}<span className="mt-1 block text-xs text-muted-foreground">Approved {new Date(approval.created_at).toLocaleDateString()}</span></TableCell>
                  <TableCell><span className={`rounded-full px-2.5 py-1 text-xs ${approval.status === "registered" ? "bg-primary/10 text-primary" : approval.status === "invited" ? "bg-secondary text-secondary-foreground" : "bg-muted text-muted-foreground"}`}>{approval.status === "registered" ? "Registered" : approval.status === "invited" ? "Invitation sent" : "Approved · not sent"}</span>{approval.invited_at && approval.status === "invited" && <span className="mt-1 block text-xs text-muted-foreground">Sent {new Date(approval.invited_at).toLocaleDateString()}</span>}</TableCell>
                  <TableCell className="text-right">{approval.status === "pending" ? <div className="flex flex-wrap justify-end gap-2"><Button size="sm" onClick={() => void sendInvitation(approval.id, approval.email)} disabled={!!invitingId || !user}>{invitingId === approval.id ? "Sending…" : "Send invitation"}</Button><Button size="sm" variant="ghost" onClick={() => void removeEmail(approval.id, approval.email, approval.status)}><Trash2 className="mr-2 size-4" aria-hidden="true" />Remove approval</Button></div> : approval.status === "invited" ? <Button size="sm" variant="ghost" onClick={() => void removeEmail(approval.id, approval.email, approval.status)}><Trash2 className="mr-2 size-4" aria-hidden="true" />Revoke invitation</Button> : <span className="text-xs text-muted-foreground">Used</span>}</TableCell>
                </TableRow>
              ))}</TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}