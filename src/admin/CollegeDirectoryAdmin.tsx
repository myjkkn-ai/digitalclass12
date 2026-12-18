import { useEffect, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as XLSX from "xlsx";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import type { Database, Tables } from "@/integrations/supabase/types";
import { hasUncodedCollegeDuplicate, parseAisheCollegeRows } from "@/student-career/college-directory-import";
import { useAdminAuth } from "./AdminAuth";

const AISHE_DIRECTORY_URL = "https://dashboard.aishe.gov.in/hedirectory/";
const AISHE_SOURCE_NAME = "AISHE Higher Education Institution Directory";
type DirectoryMatch = Database["public"]["Functions"]["search_college_directory"]["Returns"][number];
type CollegeRequest = Tables<"college_directory_requests">;
type Editor = { id: string | null; aisheCode: string; name: string; state: string; district: string; institutionType: string; sourceName: string; sourceUrl: string; isVerified: boolean; preserveCorrection: boolean };

const blankEditor = (): Editor => ({ id: null, aisheCode: "", name: "", state: "", district: "", institutionType: "", sourceName: "Admin-verified record", sourceUrl: "", isVerified: false, preserveCorrection: false });

function message(error: unknown) {
  return error instanceof Error ? error.message : "Please try again.";
}

export default function CollegeDirectoryAdmin() {
  const queryClient = useQueryClient();
  const { user } = useAdminAuth();
  const [editor, setEditor] = useState<Editor>(blankEditor);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [importing, setImporting] = useState(false);
  const [importProgress, setImportProgress] = useState<{ done: number; total: number } | null>(null);
  const [importMessage, setImportMessage] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  const countQuery = useQuery({
    queryKey: ["college-directory-count"],
    queryFn: async () => {
      const { count, error } = await supabase.from("college_directory").select("id", { count: "exact", head: true });
      if (error) throw error;
      return count ?? 0;
    },
  });

  const matchesQuery = useQuery<DirectoryMatch[]>({
    queryKey: ["college-directory-admin-search", debouncedSearch],
    enabled: debouncedSearch.length >= 3,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("search_college_directory", { p_query: debouncedSearch, p_state: null, p_district: null, p_limit: 20 });
      if (error) throw error;
      return data ?? [];
    },
  });

  const requestsQuery = useQuery({
    queryKey: ["college-directory-admin-requests"],
    queryFn: async () => {
      const { data, error } = await supabase.from("college_directory_requests").select("*").eq("status", "pending").order("created_at", { ascending: false }).limit(100);
      if (error) throw error;
      return data ?? [];
    },
  });

  const reviewMutation = useMutation({
    mutationFn: async ({ request, decision }: { request: CollegeRequest; decision: "approve" | "reject" }) => {
      const { error } = await supabase.rpc("review_college_directory_request", { p_request_id: request.id, p_decision: decision, p_review_note: null });
      if (error) throw error;
      return decision;
    },
    onSuccess: async (decision) => {
      toast.success(decision === "approve" ? "College request approved and added to the directory." : "College request declined.");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["college-directory-admin-requests"] }),
        queryClient.invalidateQueries({ queryKey: ["college-directory-count"] }),
        queryClient.invalidateQueries({ queryKey: ["college-directory-states"] }),
        queryClient.invalidateQueries({ queryKey: ["college-directory-admin-search"] }),
      ]);
    },
    onError: () => toast.error("The request could not be reviewed. Please refresh and try again."),
  });

  const selectRecord = (college: DirectoryMatch) => setEditor({
    id: college.id,
    aisheCode: college.aishe_code ?? "",
    name: college.name,
    state: college.state,
    district: college.district,
    institutionType: college.institution_type ?? "",
    sourceName: college.source_name,
    sourceUrl: college.source_url ?? "",
    isVerified: college.is_verified,
    preserveCorrection: Boolean(college.aishe_code),
  });

  const saveRecord = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving || !user) return;
    if (editor.name.trim().length < 3 || editor.state.trim().length < 2 || editor.district.trim().length < 2 || editor.sourceName.trim().length < 2) {
      toast.error("Enter the college name, state, district, and source.");
      return;
    }
    setSaving(true);
    const payload = {
      aishe_code: editor.aisheCode.trim() || null,
      name: editor.name.trim(),
      state: editor.state.trim(),
      district: editor.district.trim(),
      institution_type: editor.institutionType.trim() || null,
      source_name: editor.sourceName.trim(),
      source_url: editor.sourceUrl.trim() || null,
      is_verified: editor.isVerified,
      is_admin_corrected: editor.id ? editor.preserveCorrection : false,
      last_verified_at: editor.isVerified ? new Date().toISOString() : null,
      updated_by: user.id,
      updated_at: new Date().toISOString(),
    };
    try {
      if (!editor.id && !payload.aishe_code) {
        const { data: possibleMatches, error: searchError } = await supabase.rpc("search_college_directory", {
          p_query: payload.name,
          p_state: payload.state,
          p_district: payload.district,
          p_limit: 50,
        });
        if (searchError) throw searchError;
        if (hasUncodedCollegeDuplicate({ name: payload.name, state: payload.state, district: payload.district, aisheCode: payload.aishe_code }, possibleMatches ?? [])) {
          toast.error("A matching college already exists. Search for that record and correct it instead.");
          return;
        }
      }
      const result = editor.id
        ? await supabase.from("college_directory").update(payload).eq("id", editor.id)
        : await supabase.from("college_directory").insert({ ...payload, created_by: user.id });
      if (result.error) throw result.error;
      toast.success(editor.id ? "College record corrected." : "College added to the directory.");
      setEditor(blankEditor());
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["college-directory-count"] }),
        queryClient.invalidateQueries({ queryKey: ["college-directory-states"] }),
        queryClient.invalidateQueries({ queryKey: ["college-directory-admin-search"] }),
      ]);
    } catch (error) {
      toast.error(`The college record could not be saved. ${message(error)}`);
    } finally {
      setSaving(false);
    }
  };

  const importAisheFile = async (file?: File) => {
    if (!file || importing) return;
    if (!/\.xlsx?$/i.test(file.name)) {
      setImportMessage("Choose the Excel file downloaded from the AISHE college directory.");
      return;
    }
    setImporting(true);
    setImportMessage("Reading the AISHE spreadsheet…");
    setImportProgress(null);
    try {
      const workbook = XLSX.read(await file.arrayBuffer(), { type: "array" });
      const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
      if (!firstSheet) throw new Error("The selected workbook has no sheets.");
      const rows = XLSX.utils.sheet_to_json(firstSheet, { header: 1, defval: "", raw: false }) as unknown[][];
      const parsed = parseAisheCollegeRows(rows);
      if (!parsed.records.length) throw new Error("No complete college records were found in this file.");
      setImportProgress({ done: 0, total: parsed.records.length });
      setImportMessage("");
      let affected = 0;
      const chunkSize = 1000;
      for (let start = 0; start < parsed.records.length; start += chunkSize) {
        const chunk = parsed.records.slice(start, start + chunkSize).map((record) => ({
          ...record,
          source_name: AISHE_SOURCE_NAME,
          source_url: AISHE_DIRECTORY_URL,
        }));
        const { data, error } = await supabase.rpc("import_college_directory_batch", { p_rows: chunk });
        if (error) throw new Error(`Stopped after ${start.toLocaleString()} records: ${error.message}`);
        affected += data ?? 0;
        setImportProgress({ done: Math.min(start + chunk.length, parsed.records.length), total: parsed.records.length });
      }
      setImportMessage(`Processed ${parsed.records.length.toLocaleString()} AISHE rows; ${affected.toLocaleString()} records were added or refreshed${parsed.duplicateCodes || parsed.incompleteRows ? `; ${parsed.duplicateCodes} duplicate codes and ${parsed.incompleteRows} incomplete rows were skipped` : ""}.`);
      toast.success("AISHE college directory import finished.");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["college-directory-count"] }),
        queryClient.invalidateQueries({ queryKey: ["college-directory-states"] }),
        queryClient.invalidateQueries({ queryKey: ["college-directory-districts"] }),
        queryClient.invalidateQueries({ queryKey: ["college-directory-admin-search"] }),
      ]);
    } catch (error) {
      setImportMessage(error instanceof Error ? error.message : "The AISHE file could not be imported.");
      toast.error("The AISHE file could not be fully imported.");
    } finally {
      setImporting(false);
    }
  };

  return (
    <section className="space-y-5" aria-labelledby="college-directory-title">
      <div><p className="text-sm text-muted-foreground">Verified institution data and student-submitted additions.</p><h2 id="college-directory-title" className="mt-1 text-2xl font-semibold tracking-tight">India-wide college directory</h2></div>

      <Card className="border-border/70 shadow-none">
        <CardHeader><CardTitle className="text-base">AISHE data</CardTitle><CardDescription>The directory currently contains {countQuery.data?.toLocaleString() ?? "—"} records. Download the current “ALL COLLEGE” Excel export from the Government AISHE directory, then upload it here to add or refresh records. Administrator corrections are preserved across imports.</CardDescription></CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap items-center gap-3"><Button type="button" variant="outline" disabled={importing} onClick={() => document.getElementById("aishe-directory-file")?.click()}>{importing ? "Importing AISHE records…" : "Import AISHE Excel"}</Button><a href={AISHE_DIRECTORY_URL} target="_blank" rel="noreferrer" className="text-sm font-medium text-primary underline">Open official AISHE directory</a><input id="aishe-directory-file" type="file" accept=".xlsx,.xls" className="sr-only" aria-label="AISHE college directory spreadsheet" disabled={importing} onChange={(event) => { void importAisheFile(event.target.files?.[0]); event.currentTarget.value = ""; }} /></div>
          {importProgress && <div className="space-y-1"><div className="flex justify-between text-xs text-muted-foreground"><span>Imported {importProgress.done.toLocaleString()} of {importProgress.total.toLocaleString()}</span><span>{Math.round(importProgress.done / importProgress.total * 100)}%</span></div><div role="progressbar" aria-label="AISHE import progress" aria-valuemin={0} aria-valuemax={importProgress.total} aria-valuenow={importProgress.done} className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full bg-primary transition-[width]" style={{ width: `${importProgress.done / importProgress.total * 100}%` }} /></div></div>}
          {importMessage && <p role={importing ? "status" : "status"} className="text-sm text-muted-foreground">{importMessage}</p>}
        </CardContent>
      </Card>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.1fr)_minmax(340px,.9fr)]">
        <Card className="border-border/70 shadow-none">
          <CardHeader><CardTitle className="text-base">Find a record to correct</CardTitle><CardDescription>Search by college name or AISHE code.</CardDescription></CardHeader>
          <CardContent className="space-y-3">
            <Input aria-label="Search the college directory for an administrator" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Type at least 3 letters" />
            {debouncedSearch.length >= 3 && matchesQuery.isLoading ? <p className="text-sm text-muted-foreground">Searching directory…</p> : null}
            {debouncedSearch.length >= 3 && matchesQuery.error ? <p role="alert" className="text-sm text-destructive">Records could not be searched.</p> : null}
            <div className="max-h-72 space-y-2 overflow-y-auto">
              {(matchesQuery.data ?? []).map((college) => <button key={college.id} type="button" onClick={() => selectRecord(college)} className="flex w-full flex-col items-start rounded-lg border p-3 text-left hover:bg-muted/50"><span className="text-sm font-medium">{college.name}</span><span className="mt-1 text-xs text-muted-foreground">{college.aishe_code || "No AISHE code"} · {college.district}, {college.state}</span><span className="mt-0.5 text-xs text-muted-foreground">{college.source_name}{college.is_verified ? " · verified" : " · not verified"}</span></button>)}
              {debouncedSearch.length >= 3 && !matchesQuery.isLoading && !matchesQuery.error && !matchesQuery.data?.length && <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">No matching directory records.</p>}
            </div>
          </CardContent>
        </Card>

        <Card className="border-border/70 shadow-none">
          <CardHeader><CardTitle className="text-base">{editor.id ? "Correct college record" : "Add a college"}</CardTitle><CardDescription>Only administrator-entered records can change the shared directory.</CardDescription></CardHeader>
          <CardContent>
            <form onSubmit={(event) => void saveRecord(event)} className="space-y-3">
              <div className="space-y-1.5"><Label htmlFor="college-admin-name">College name</Label><Input id="college-admin-name" required minLength={3} maxLength={300} value={editor.name} onChange={(event) => setEditor((current) => ({ ...current, name: event.target.value }))} /></div>
              <div className="grid gap-3 sm:grid-cols-2"><div className="space-y-1.5"><Label htmlFor="college-admin-state">State or union territory</Label><Input id="college-admin-state" required maxLength={100} value={editor.state} onChange={(event) => setEditor((current) => ({ ...current, state: event.target.value }))} /></div><div className="space-y-1.5"><Label htmlFor="college-admin-district">District</Label><Input id="college-admin-district" required maxLength={100} value={editor.district} onChange={(event) => setEditor((current) => ({ ...current, district: event.target.value }))} /></div></div>
              <div className="grid gap-3 sm:grid-cols-2"><div className="space-y-1.5"><Label htmlFor="college-admin-type">Institution type</Label><Input id="college-admin-type" maxLength={120} value={editor.institutionType} onChange={(event) => setEditor((current) => ({ ...current, institutionType: event.target.value }))} /></div><div className="space-y-1.5"><Label htmlFor="college-admin-aishe">AISHE code (optional)</Label><Input id="college-admin-aishe" maxLength={40} value={editor.aisheCode} onChange={(event) => setEditor((current) => ({ ...current, aisheCode: event.target.value }))} /></div></div>
              <div className="space-y-1.5"><Label htmlFor="college-admin-source">Source</Label><Input id="college-admin-source" required maxLength={160} value={editor.sourceName} onChange={(event) => setEditor((current) => ({ ...current, sourceName: event.target.value }))} placeholder="AISHE, UGC, AICTE, or another verified source" /></div>
              <div className="space-y-1.5"><Label htmlFor="college-admin-source-url">Source link (optional)</Label><Input id="college-admin-source-url" type="url" maxLength={2048} value={editor.sourceUrl} onChange={(event) => setEditor((current) => ({ ...current, sourceUrl: event.target.value }))} placeholder="https://" /></div>
              <label className="flex items-start gap-2 rounded-lg border p-3 text-sm"><input type="checkbox" className="mt-0.5 size-4 accent-primary" checked={editor.isVerified} onChange={(event) => setEditor((current) => ({ ...current, isVerified: event.target.checked }))} /><span>Mark this record as verified against the listed source</span></label>
              {editor.id && editor.aisheCode && <label className="flex items-start gap-2 rounded-lg border p-3 text-sm"><input type="checkbox" className="mt-0.5 size-4 accent-primary" checked={editor.preserveCorrection} onChange={(event) => setEditor((current) => ({ ...current, preserveCorrection: event.target.checked }))} /><span>Preserve this correction during future AISHE imports</span></label>}
              <div className="flex flex-wrap gap-2"><Button type="submit" disabled={saving}>{saving ? "Saving…" : editor.id ? "Save correction" : "Add college"}</Button>{editor.id && <Button type="button" variant="outline" onClick={() => setEditor(blankEditor())}>Cancel edit</Button>}</div>
            </form>
          </CardContent>
        </Card>
      </div>

      <Card className="border-border/70 shadow-none">
        <CardHeader><CardTitle className="text-base">Missing-college requests</CardTitle><CardDescription>Approve only after verifying the institution and its location.</CardDescription></CardHeader>
        <CardContent className="space-y-3">
          {requestsQuery.isLoading ? <p className="text-sm text-muted-foreground">Loading requests…</p> : requestsQuery.error ? <p role="alert" className="text-sm text-destructive">Requests could not be loaded.</p> : requestsQuery.data?.length ? requestsQuery.data.map((request) => (
            <div key={request.id} className="flex flex-col gap-3 rounded-xl border p-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0"><p className="font-medium">{request.proposed_name}</p><p className="text-sm text-muted-foreground">{request.district}, {request.state}</p><p className="text-xs text-muted-foreground">Requested {new Date(request.created_at).toLocaleDateString()}{request.supporting_url ? <> · <a href={request.supporting_url} target="_blank" rel="noreferrer" className="underline">Review source</a></> : ""}</p></div>
              <div className="flex shrink-0 gap-2"><Button size="sm" disabled={reviewMutation.isPending} onClick={() => reviewMutation.mutate({ request, decision: "approve" })}>Approve</Button><Button size="sm" variant="outline" disabled={reviewMutation.isPending} onClick={() => reviewMutation.mutate({ request, decision: "reject" })}>Decline</Button></div>
            </div>
          )) : <p className="rounded-lg border border-dashed p-5 text-center text-sm text-muted-foreground">No pending college requests.</p>}
        </CardContent>
      </Card>
    </section>
  );
}