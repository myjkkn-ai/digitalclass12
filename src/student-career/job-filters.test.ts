import { describe, expect, it } from "vitest";
import { filterJobListings } from "./job-filters";

const jobs = [
  { title: "Data Engineer", company_name: "North Co", location: "Berlin", country: "Europe", is_remote: false, job_type: "full_time", required_skills: ["Python", "SQL"], minimum_experience: "3 years" },
  { title: "Graduate Developer", company_name: "South Co", location: "London", country: "United Kingdom", is_remote: true, job_type: "internship", required_skills: ["JavaScript"], minimum_experience: "Entry level" },
  { title: "Remote Analyst", company_name: "Global Co", location: "USA, Canada", country: null, is_remote: true, job_type: "part_time", required_skills: ["SQL"], minimum_experience: null },
];

const indiaJobs = [
  { title: "Tamil Nadu Developer", company_name: "Chennai Studio", location: "Chennai", country: "Tamil Nadu", is_remote: false, job_type: "full_time", required_skills: ["React"], minimum_experience: "Entry level" },
  { title: "Analyst", company_name: "Mumbai Data", location: "Mumbai", country: "India", is_remote: false, job_type: "full_time", required_skills: ["SQL"], minimum_experience: "0-2 years" },
  { title: "Developer", company_name: "London Tech", location: "London", country: "United Kingdom", is_remote: false, job_type: "full_time", required_skills: ["React"], minimum_experience: "Entry level" },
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

  it("includes Indian state-only and country-labeled listings in the India region", () => {
    expect(filterJobListings(indiaJobs, "", "india", "all").map((job) => job.company_name)).toEqual(["Chennai Studio", "Mumbai Data"]);
    expect(filterJobListings(indiaJobs, "", "local", "all", { studentLocation: "Chennai" }).map((job) => job.company_name)).toEqual(["Chennai Studio"]);
    expect(filterJobListings(indiaJobs, "", "foreign", "all").map((job) => job.company_name)).toEqual(["London Tech"]);
  });
});