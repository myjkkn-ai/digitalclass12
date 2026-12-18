import { useEffect, useState, type FormEvent } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";

type CollegeMatch = Database["public"]["Functions"]["search_college_directory"]["Returns"][number];

type Props = {
  id: string;
  value: string;
  selectedCollegeId: string | null;
  requesterId: string;
  onChange: (name: string, collegeId: string | null) => void;
};

export function CollegeDirectoryPicker({ id, value, selectedCollegeId, requesterId, onChange }: Props) {
  const queryClient = useQueryClient();
  const [focused, setFocused] = useState(false);
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [stateFilter, setStateFilter] = useState("");
  const [districtFilter, setDistrictFilter] = useState("");
  const [requestOpen, setRequestOpen] = useState(false);
  const [requestName, setRequestName] = useState("");
  const [requestState, setRequestState] = useState("");
  const [requestDistrict, setRequestDistrict] = useState("");
  const [supportingUrl, setSupportingUrl] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(value.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [value]);

  const statesQuery = useQuery({
    queryKey: ["college-directory-states"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("list_college_directory_states");
      if (error) throw error;
      return data ?? [];
    },
  });

  const districtsQuery = useQuery({
    queryKey: ["college-directory-districts", stateFilter],
    enabled: !!stateFilter,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("list_college_directory_districts", { p_state: stateFilter });
      if (error) throw error;
      return data ?? [];
    },
  });

  const searchQuery = useQuery<CollegeMatch[]>({
    queryKey: ["college-directory-search", debouncedQuery, stateFilter, districtFilter],
    enabled: focused && debouncedQuery.length >= 3,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("search_college_directory", {
        p_query: debouncedQuery,
        p_state: stateFilter || null,
        p_district: districtFilter || null,
        p_limit: 15,
      });
      if (error) throw error;
      return data ?? [];
    },
  });

  const requestDistrictsQuery = useQuery({
    queryKey: ["college-directory-request-districts", requestState],
    enabled: requestOpen && !!requestState,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("list_college_directory_districts", { p_state: requestState });
      if (error) throw error;
      return data ?? [];
    },
  });

  const requestMutation = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("college_directory_requests").insert({
        submitted_by: requesterId,
        proposed_name: requestName.trim(),
        state: requestState,
        district: requestDistrict,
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
    setRequestState(stateFilter);
    setRequestDistrict(districtFilter);
    setRequestOpen(true);
  };

  const submitRequest = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (requestName.trim().length < 3 || requestName.trim().length > 300) {
      toast.error("Enter a college name between 3 and 300 characters.");
      return;
    }
    requestMutation.mutate();
  };

  const results = searchQuery.data ?? [];

  return (
    <div className="space-y-2">
      <div className="relative">
        <Input
          id={id}
          value={value}
          maxLength={300}
          autoComplete="off"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={focused && debouncedQuery.length >= 3}
          aria-controls={`${id}-results`}
          placeholder="Type a college name"
          onFocus={() => setFocused(true)}
          onKeyDown={(event) => { if (event.key === "Escape") setFocused(false); }}
          onChange={(event) => { setFocused(true); onChange(event.target.value, null); }}
        />
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          <select
            aria-label="Filter colleges by state"
            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            value={stateFilter}
            onChange={(event) => { setStateFilter(event.target.value); setDistrictFilter(""); }}
          >
            <option value="">All states and union territories</option>
            {(statesQuery.data ?? []).map(({ state_name }) => <option key={state_name} value={state_name}>{state_name}</option>)}
          </select>
          <select
            aria-label="Filter colleges by district"
            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm disabled:opacity-60"
            value={districtFilter}
            disabled={!stateFilter || districtsQuery.isLoading}
            onChange={(event) => setDistrictFilter(event.target.value)}
          >
            <option value="">All districts</option>
            {(districtsQuery.data ?? []).map(({ district_name }) => <option key={district_name} value={district_name}>{district_name}</option>)}
          </select>
        </div>
        {focused && debouncedQuery.length >= 3 && (
          <div id={`${id}-results`} role="listbox" aria-label="College directory results" className="absolute left-0 right-0 z-30 mt-2 max-h-72 overflow-y-auto rounded-xl border bg-popover p-1 shadow-xl">
            {searchQuery.isLoading ? <p role="status" className="p-3 text-sm text-muted-foreground">Searching the AISHE directory…</p> : searchQuery.error ? <p role="alert" className="p-3 text-sm text-destructive">The college directory could not be searched. Please try again.</p> : results.length ? results.map((college) => (
              <button
                key={college.id}
                type="button"
                role="option"
                aria-selected={selectedCollegeId === college.id}
                className="flex w-full flex-col items-start rounded-lg px-3 py-2.5 text-left hover:bg-accent focus:bg-accent focus:outline-none"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => { onChange(college.name, college.id); setFocused(false); }}
              >
                <span className="text-sm font-medium">{college.name}</span>
                <span className="mt-0.5 text-xs text-muted-foreground">{college.district}, {college.state}{college.institution_type ? ` · ${college.institution_type}` : ""}</span>
              </button>
            )) : (
              <div className="space-y-2 p-3">
                <p role="status" className="text-sm text-muted-foreground">No matching college was found in the directory.</p>
                <Button type="button" size="sm" variant="outline" onMouseDown={(event) => event.preventDefault()} onClick={openRequest}>Request this college</Button>
              </div>
            )}
            {results.length > 0 && <div className="border-t px-3 py-2.5"><p className="text-xs text-muted-foreground">Can’t find the exact college?</p><Button type="button" size="sm" variant="outline" className="mt-2" onMouseDown={(event) => event.preventDefault()} onClick={openRequest}>Request this college</Button></div>}
          </div>
        )}
      </div>
      <p className="text-xs text-muted-foreground">Searches the verified AISHE directory. You can also enter an unlisted institution and request it for review.</p>

      <Dialog open={requestOpen} onOpenChange={setRequestOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Request a missing college</DialogTitle>
            <DialogDescription>Administrators review requests before adding colleges to the shared directory.</DialogDescription>
          </DialogHeader>
          <form onSubmit={submitRequest} className="space-y-4">
            <div className="space-y-2"><Label htmlFor={`${id}-request-name`}>College name</Label><Input id={`${id}-request-name`} required minLength={3} maxLength={300} value={requestName} onChange={(event) => setRequestName(event.target.value)} /></div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2"><Label htmlFor={`${id}-request-state`}>State or union territory</Label><select id={`${id}-request-state`} required value={requestState} onChange={(event) => { setRequestState(event.target.value); setRequestDistrict(""); }} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"><option value="">Select a state</option>{(statesQuery.data ?? []).map(({ state_name }) => <option key={state_name} value={state_name}>{state_name}</option>)}</select></div>
              <div className="space-y-2"><Label htmlFor={`${id}-request-district`}>District</Label><select id={`${id}-request-district`} required disabled={!requestState || requestDistrictsQuery.isLoading} value={requestDistrict} onChange={(event) => setRequestDistrict(event.target.value)} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"><option value="">Select a district</option>{(requestDistrictsQuery.data ?? []).map(({ district_name }) => <option key={district_name} value={district_name}>{district_name}</option>)}</select></div>
            </div>
            <div className="space-y-2"><Label htmlFor={`${id}-request-source`}>Official source link (optional)</Label><Input id={`${id}-request-source`} type="url" maxLength={2048} value={supportingUrl} onChange={(event) => setSupportingUrl(event.target.value)} placeholder="https://" /></div>
            <DialogFooter><Button type="button" variant="outline" onClick={() => setRequestOpen(false)}>Cancel</Button><Button type="submit" disabled={requestMutation.isPending || !requestState || !requestDistrict}>{requestMutation.isPending ? "Sending request…" : "Send request"}</Button></DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}