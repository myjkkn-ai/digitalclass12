export const genderOptions = ["Male", "Female", "Third Gender"] as const;
export type GenderOption = typeof genderOptions[number] | "";

export const semesterOptions = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "Completed"] as const;
export type SemesterOption = typeof semesterOptions[number] | "";

export const degreeSuggestions = [
  "B.A.", "B.B.A.", "B.Com.", "B.Des.", "B.E. / B.Tech.", "B.Ed.", "B.Pharm.", "B.Sc.", "BCA", "LL.B.",
  "M.A.", "M.Com.", "M.Des.", "M.E. / M.Tech.", "M.Ed.", "M.Pharm.", "M.Sc.", "MBA", "MBBS", "MCA", "MD", "Ph.D.", "Diploma", "Other",
] as const;

// Starter suggestions from the Tamil Nadu Directorate of Collegiate Education's university list.
// Students can still enter any college or university not listed here.
export const collegeSuggestions = [
  "University of Madras",
  "Annamalai University",
  "Madurai Kamaraj University",
  "Tamil Nadu Agricultural University",
  "Anna University",
  "Tamil University",
  "Bharathiar University",
  "Bharathidasan University",
  "Mother Teresa Women's University",
  "Alagappa University",
  "Manonmaniam Sundaranar University",
  "Tamil Nadu Dr. Ambedkar Law University",
  "Thiruvalluvar University",
  "Tamil Nadu Open University",
] as const;

const departmentGroups = {
  engineering: [
    "Computer Science and Engineering", "Artificial Intelligence and Data Science", "Information Technology",
    "Electronics and Communication Engineering", "Electrical and Electronics Engineering", "Mechanical Engineering",
    "Civil Engineering", "Chemical Engineering", "Biomedical Engineering", "Biotechnology", "Cyber Security",
  ],
  science: ["Mathematics", "Physics", "Chemistry", "Computer Science", "Information Technology", "Statistics", "Biotechnology", "Microbiology", "Biochemistry", "Psychology"],
  computer: ["Computer Applications", "Data Science", "Information Technology", "Artificial Intelligence and Machine Learning", "Cyber Security"],
  commerce: ["Commerce", "Accounting and Finance", "Banking and Insurance", "Corporate Secretaryship", "Business Analytics", "Computer Applications"],
  arts: ["English", "Tamil", "History", "Economics", "Psychology", "Sociology", "Political Science", "Journalism"],
  management: ["Business Administration", "Finance", "Marketing", "Human Resources", "Operations", "Business Analytics"],
  pharmacy: ["Pharmacy", "Pharmaceutics", "Pharmacology", "Pharmaceutical Chemistry"],
  health: ["Medicine", "Nursing", "Allied Health Sciences", "Public Health", "Dentistry"],
  education: ["Education", "Special Education", "Educational Psychology"],
  law: ["Law", "Corporate Law", "Criminal Law", "Constitutional Law"],
  design: ["Communication Design", "Industrial Design", "Fashion Design", "User Experience Design"],
  general: ["General Studies", "Interdisciplinary Studies", "Other"],
} as const;

function normalized(value: string) {
  return value.trim().toLowerCase().replace(/[^a-z]/g, "");
}

export function normalizeGender(value: string | null | undefined): GenderOption {
  const gender = normalized(value ?? "");
  if (["male", "man", "m"].includes(gender)) return "Male";
  if (["female", "woman", "f"].includes(gender)) return "Female";
  if (["thirdgender", "nonbinary", "other", "selfdescribe"].includes(gender)) return "Third Gender";
  return "";
}

export function normalizeSemester(value: string | null | undefined): SemesterOption {
  if (!value) return "";
  return semesterOptions.find((option) => option === value) ?? "";
}

export function departmentOptionsForDegree(degree: string) {
  const value = normalized(degree);
  if (/^(be|btech|me|mtech)/.test(value) || value.includes("engineering")) return departmentGroups.engineering;
  if (/^(bsc|msc)/.test(value) || value.includes("science")) return departmentGroups.science;
  if (/^(bca|mca)/.test(value) || value.includes("computerapplication")) return departmentGroups.computer;
  if (/^(bcom|mcom)/.test(value) || value.includes("commerce")) return departmentGroups.commerce;
  if (/^(ba|ma)/.test(value) || value.includes("arts")) return departmentGroups.arts;
  if (/^(bba|mba)/.test(value) || value.includes("management")) return departmentGroups.management;
  if (value.includes("pharm")) return departmentGroups.pharmacy;
  if (["mbbs", "md", "bds", "nursing"].some((prefix) => value.startsWith(prefix))) return departmentGroups.health;
  if (value.includes("education") || value === "bed" || value === "med") return departmentGroups.education;
  if (value.includes("law") || value === "llb") return departmentGroups.law;
  if (value.includes("design")) return departmentGroups.design;
  return departmentGroups.general;
}