import { useEffect, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ChevronsUpDown } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { supabase } from "@/integrations/supabase/client";

type Props = {
  id: string;
  value: string;
  collegeId: string | null;
  requesterId: string;
  onChange: (name: string, collegeId: string | null) => void;
};

export function CollegeDirectoryPicker({ id, value, collegeId, requesterId, onChange }: Props) {
  const queryClient = useQueryClient();
  const [selectedState, setSelectedState] = useState("");
  const [selectedDistrict, setSelectedDistrict] = useState("");
  const [stateMenuOpen, setStateMenuOpen] = useState(false);
  const [districtMenuOpen, setDistrictMenuOpen] = useState(false);
  const [collegeSearch, setCollegeSearch] = useState("");
  const [collegeMenuOpen, setCollegeMenuOpen] = useState(false);
  const [manualEntry, setManualEntry] = useState(false);
  const [requestOpen, setRequestOpen] = useState(false);
  const [requestName, setRequestName] = useState("");
  const [requestState, setRequestState] = useState("");
  const [requestDistrict, setRequestDistrict] = useState("");
  const [supportingUrl, setSupportingUrl] = useState("");

  const statesQuery = useQuery({
    queryKey: ["college-directory-states"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("list_college_directory_states");
      if (error) throw error;
      return data.map(({ state_name }) => state_name);
    },
  });

  const districtsQuery = useQuery({
    queryKey: ["college-directory-districts", selectedState],
    enabled: Boolean(selectedState),
    queryFn: async () => {
      const { data, error } = await supabase.rpc("list_college_directory_districts", { p_state: selectedState });
      if (error) throw error;
      return data.map(({ district_name }) => district_name);
    },
  });

  const collegesQuery = useQuery({
    queryKey: ["college-directory-student-search", selectedState, selectedDistrict, collegeSearch.trim()],
    enabled: Boolean(selectedState && selectedDistrict),
    queryFn: async () => {
      const { data, error } = await supabase.rpc("search_college_directory", {
        p_query: collegeSearch.trim(),
        p_state: selectedState,
        p_district: selectedDistrict,
        p_limit: 50,
      });
      if (error) throw error;
      return data;
    },
  });

  const savedCollegeQuery = useQuery({
    queryKey: ["college-directory-saved-selection", collegeId, value],
    enabled: Boolean(collegeId && value.trim().length >= 3),
    queryFn: async () => {
      const { data, error } = await supabase.rpc("search_college_directory", {
        p_query: value.trim(),
        p_state: null,
        p_district: null,
        p_limit: 50,
      });
      if (error) throw error;
      return data.find((college) => college.id === collegeId) ?? null;
    },
  });

  useEffect(() => {
    const savedCollege = savedCollegeQuery.data;
    if (!savedCollege) return;
    setSelectedState(savedCollege.state);
    setSelectedDistrict(savedCollege.district);
    setManualEntry(false);
  }, [savedCollegeQuery.data]);

  useEffect(() => {
    if (collegeId) setManualEntry(false);
    else if (value.trim()) setManualEntry(true);
  }, [collegeId, value]);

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

  const clearCollege = () => onChange("", null);

  const openRequest = () => {
    setRequestName(value.trim());
    setRequestState(selectedState);
    setRequestDistrict(selectedDistrict);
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
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor={`${id}-state`}>State / union territory</Label>
          <Popover open={stateMenuOpen} onOpenChange={setStateMenuOpen}>
            <PopoverTrigger asChild>
              <Button id={`${id}-state`} type="button" variant="outline" role="combobox" aria-label="Select state" aria-expanded={stateMenuOpen} className="w-full justify-between font-normal">
                <span className="truncate">{selectedState || "Select a state"}</span><ChevronsUpDown className="ml-2 size-4 shrink-0 opacity-50" />
              </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-[var(--radix-popover-trigger-width)] p-0">
              <Command>
                <CommandInput aria-label="Search states" placeholder="Search states and union territories…" />
                <CommandList>
                  {statesQuery.isLoading ? <CommandEmpty>Loading states…</CommandEmpty> : statesQuery.error ? <CommandEmpty>State list could not be loaded.</CommandEmpty> : <CommandEmpty>No matching states.</CommandEmpty>}
                  <CommandGroup>
                    {(statesQuery.data ?? []).map((state) => (
                      <CommandItem key={state} value={state} onSelect={() => {
                        setSelectedState(state);
                        setSelectedDistrict("");
                        setCollegeSearch("");
                        clearCollege();
                        setStateMenuOpen(false);
                      }}>
                        <Check className={`mr-2 size-4 ${selectedState === state ? "opacity-100" : "opacity-0"}`} />{state}
                      </CommandItem>
                    ))}
                  </CommandGroup>
                </CommandList>
              </Command>
            </PopoverContent>
          </Popover>
          {statesQuery.error && <p role="alert" className="text-xs text-destructive">State list could not be loaded. Please refresh and try again.</p>}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={`${id}-district`}>District</Label>
          <Popover open={districtMenuOpen} onOpenChange={setDistrictMenuOpen}>
            <PopoverTrigger asChild>
              <Button id={`${id}-district`} type="button" variant="outline" role="combobox" aria-label="Select district" aria-expanded={districtMenuOpen} disabled={!selectedState} className="w-full justify-between font-normal">
                <span className="truncate">{selectedDistrict || (!selectedState ? "Select a state first" : "Select a district")}</span><ChevronsUpDown className="ml-2 size-4 shrink-0 opacity-50" />
              </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-[var(--radix-popover-trigger-width)] p-0">
              <Command>
                <CommandInput aria-label="Search districts" placeholder="Search districts…" />
                <CommandList>
                  {districtsQuery.isLoading ? <CommandEmpty>Loading districts…</CommandEmpty> : districtsQuery.error ? <CommandEmpty>Districts could not be loaded.</CommandEmpty> : <CommandEmpty>No matching districts.</CommandEmpty>}
                  <CommandGroup>
                    {(districtsQuery.data ?? []).map((district) => (
                      <CommandItem key={district} value={district} onSelect={() => {
                        setSelectedDistrict(district);
                        setCollegeSearch("");
                        clearCollege();
                        setDistrictMenuOpen(false);
                      }}>
                        <Check className={`mr-2 size-4 ${selectedDistrict === district ? "opacity-100" : "opacity-0"}`} />{district}
                      </CommandItem>
                    ))}
                  </CommandGroup>
                </CommandList>
              </Command>
            </PopoverContent>
          </Popover>
          {districtsQuery.error && <p role="alert" className="text-xs text-destructive">Districts could not be loaded for this state.</p>}
        </div>
      </div>

      {!manualEntry ? (
        <div className="space-y-2">
          <Popover open={collegeMenuOpen} onOpenChange={setCollegeMenuOpen}>
            <PopoverTrigger asChild>
              <Button id={id} type="button" variant="outline" role="combobox" aria-label="Choose college" aria-expanded={collegeMenuOpen} className="w-full justify-between font-normal">
                <span className="truncate">{value || "Select a college"}</span>
                <ChevronsUpDown className="ml-2 size-4 shrink-0 opacity-50" />
              </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-[var(--radix-popover-trigger-width)] p-0">
              <Command shouldFilter={false}>
                <CommandInput aria-label="Search colleges in selected district" placeholder="Search colleges in this district…" value={collegeSearch} onValueChange={setCollegeSearch} />
                <CommandList>
                  {!selectedState || !selectedDistrict ? (
                    <CommandEmpty>Select a state and district first.</CommandEmpty>
                  ) : collegesQuery.isLoading ? (
                    <CommandEmpty>Loading colleges…</CommandEmpty>
                  ) : collegesQuery.error ? (
                    <CommandEmpty>College records could not be loaded. Please try again.</CommandEmpty>
                  ) : (collegesQuery.data?.length ?? 0) === 0 ? (
                    <CommandEmpty>No colleges found in this district.</CommandEmpty>
                  ) : (
                    <CommandGroup heading="Official directory">
                      {collegesQuery.data?.map((college) => (
                        <CommandItem
                          key={college.id}
                          value={`${college.name} ${college.district} ${college.state}`}
                          onSelect={() => {
                            onChange(college.name, college.id);
                            setCollegeMenuOpen(false);
                          }}
                        >
                          <Check className={`mr-2 size-4 ${collegeId === college.id ? "opacity-100" : "opacity-0"}`} />
                          <span className="min-w-0">
                            <span className="block truncate">{college.name}</span>
                            <span className="block truncate text-xs text-muted-foreground">{college.district}, {college.state}</span>
                          </span>
                        </CommandItem>
                      ))}
                    </CommandGroup>
                  )}
                </CommandList>
              </Command>
            </PopoverContent>
          </Popover>
          {collegeId && <p className="text-xs text-muted-foreground">Selected from the verified AISHE college directory.</p>}
        </div>
      ) : (
        <div className="space-y-2">
          <Input id={id} value={value} maxLength={300} autoComplete="organization" placeholder="Enter your college or university" onChange={(event) => onChange(event.target.value, null)} />
          <Button type="button" size="sm" variant="outline" disabled={!value.trim()} onClick={openRequest}>Suggest this college for review</Button>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <p className="text-xs text-muted-foreground">Official AISHE records are searchable after selecting a state and district.</p>
        <Button type="button" variant="link" size="sm" className="h-auto p-0 text-xs" onClick={() => { setManualEntry((current) => !current); setCollegeMenuOpen(false); }}>
          {manualEntry ? "Browse official directory" : "Enter college manually"}
        </Button>
      </div>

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