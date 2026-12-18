export function recruiterSelectionCountQuery(service: {
  from: (table: "job_applications") => any;
}) {
  return service
    .from("job_applications")
    .select("id, job_listings!inner(source)", { count: "exact", head: true })
    .eq("status", "selected")
    .eq("job_listings.source", "recruiter");
}