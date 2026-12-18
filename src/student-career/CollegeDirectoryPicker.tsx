import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";

type Props = {
  id: string;
  value: string;
  requesterId: string;
  onChange: (name: string, collegeId: string | null) => void;
};

export function CollegeDirectoryPicker({ id, value, requesterId, onChange }: Props) {
  const queryClient = useQueryClient();
  const [requestOpen, setRequestOpen] = useState(false);
  const [requestName, setRequestName] = useState("");
  const [requestState, setRequestState] = useState("");
  const [requestDistrict, setRequestDistrict] = useState("");
  const [supportingUrl, setSupportingUrl] = useState("");

  const requestMutation = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("college_directory_requests").insert({
        submitted_by: requesterId,
        proposed_name: requestName.trim(),
        state: requestState.trim(),
        district: requestDistrict.trim(),
        supporting_url: supportingUrl.trim() || null,
      });
      if (error) throw error;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["college-directory-admin-requests"] });
      setRequestOpen(false);
      setSupportingUrl("");
      toast.success("Your college request was sent for administrator review.");
    },
    onError: () => toast.error("Your college request could not be sent. Please check your connection and try again."),
  });

  const openRequest = () => {
    setRequestName(value.trim());
    setRequestOpen(true);
  };

  const submitRequest = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (requestName.trim().length < 3 || requestName.trim().length > 300) {
      toast.error("Enter a college name between 3 and 300 characters.");
      return;
    }
    if (!requestState.trim() || !requestDistrict.trim()) {
      toast.error("Enter the college’s state and district.");
      return;
    }
    requestMutation.mutate();
  };

  return (
    <div className="space-y-2">
      <Input id={id} value={value} maxLength={300} autoComplete="organization" placeholder="Enter your college or university" onChange={(event) => onChange(event.target.value, null)} />
      <p className="text-xs text-muted-foreground">Directory search is administrator-only. Enter your college manually, or suggest it for review.</p>
      <Button type="button" size="sm" variant="outline" disabled={!value.trim()} onClick={openRequest}>Suggest this college for review</Button>

      <Dialog open={requestOpen} onOpenChange={setRequestOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Suggest a college for review</DialogTitle>
            <DialogDescription>Administrators review these details before adding a college to the directory.</DialogDescription>
          </DialogHeader>
          <form onSubmit={submitRequest} className="space-y-4">
            <div className="space-y-2"><Label htmlFor={`${id}-request-name`}>College name</Label><Input id={`${id}-request-name`} required minLength={3} maxLength={300} value={requestName} onChange={(event) => setRequestName(event.target.value)} /></div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2"><Label htmlFor={`${id}-request-state`}>State or union territory</Label><Input id={`${id}-request-state`} required maxLength={120} value={requestState} onChange={(event) => setRequestState(event.target.value)} /></div>
              <div className="space-y-2"><Label htmlFor={`${id}-request-district`}>District</Label><Input id={`${id}-request-district`} required maxLength={120} value={requestDistrict} onChange={(event) => setRequestDistrict(event.target.value)} /></div>
            </div>
            <div className="space-y-2"><Label htmlFor={`${id}-request-source`}>Official source link (optional)</Label><Input id={`${id}-request-source`} type="url" maxLength={2048} value={supportingUrl} onChange={(event) => setSupportingUrl(event.target.value)} placeholder="https://" /></div>
            <DialogFooter><Button type="button" variant="outline" onClick={() => setRequestOpen(false)}>Cancel</Button><Button type="submit" disabled={requestMutation.isPending || !requestState || !requestDistrict}>{requestMutation.isPending ? "Sending request…" : "Send request"}</Button></DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}