import { describe, expect, it } from "vitest";
import { filterJobListings } from "./job-filters";

const jobs = [
  { title: "Data Engineer", company_name: "North Co", location: "Berlin", country: "Europe", is_remote: false, job_type: "full_time", required_skills: ["Python", "SQL"], minimum_experience: "3 years" },
  { title: "Graduate Developer", company_name: "South Co", location: "London", country: "United Kingdom", is_remote: true, job_type: "internship", required_skills: ["JavaScript"], minimum_experience: "Entry level" },
  { title: "Remote Analyst", company_name: "Global Co", location: "USA, Canada", country: null, is_remote: true, job_type: "part_time", required_skills: ["SQL"], minimum_experience: null },
];

describe("public job filters", () => {
  it("includes both Europe and UK rows in the Europe/UK filter", () => {
    expect(filterJobListings(jobs, "", "europe", "all").map((job) => job.company_name)).toEqual(["North Co", "South Co"]);
  });

  it("returns only remote listings and supports skill/title search", () => {
    expect(filterJobListings(jobs, "SQL", "remote", "all").map((job) => job.company_name)).toEqual(["Global Co"]);
    expect(filterJobListings(jobs, "graduate", "all", "intern").map((job) => job.company_name)).toEqual(["South Co"]);
  });

  it("filters by country, local city text, role, company, and supplied experience level", () => {
    expect(filterJobListings(jobs, "", "india", "all")).toEqual([]);
    expect(filterJobListings(jobs, "", "local", "all", { studentLocation: "Berlin" }).map((job) => job.company_name)).toEqual(["North Co"]);
    expect(filterJobListings(jobs, "", "foreign", "all", { role: "graduate", company: "South", experience: "entry" }).map((job) => job.company_name)).toEqual(["South Co"]);
  });

  it("matches a manually saved city or state from a list of preferred locations", () => {
    expect(filterJobListings(jobs, "", "local", "all", { studentLocation: ["Chennai", "Berlin"] }).map((job) => job.company_name)).toEqual(["North Co"]);
  });
});