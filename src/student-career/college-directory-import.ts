export type AisheCollegeImportRecord = {
  aishe_code: string;
  name: string;
  state: string;
  district: string;
  institution_type: string | null;
};

export type AisheCollegeImportResult = {
  records: AisheCollegeImportRecord[];
  duplicateCodes: number;
  incompleteRows: number;
};

const text = (value: unknown) => String(value ?? "").trim();
const headerKey = (value: unknown) => text(value).toLowerCase().replace(/[^a-z0-9]/g, "");
const normalizedLocationText = (value: string) => value.trim().replace(/\s+/g, " ").toLocaleLowerCase();

export type CollegeDirectoryNameLocation = { name: string; state: string; district: string };

export function hasUncodedCollegeDuplicate(
  proposed: CollegeDirectoryNameLocation & { aisheCode?: string | null },
  matches: CollegeDirectoryNameLocation[],
) {
  if (text(proposed.aisheCode)) return false;
  return matches.some((match) =>
    normalizedLocationText(match.name) === normalizedLocationText(proposed.name)
    && normalizedLocationText(match.state) === normalizedLocationText(proposed.state)
    && normalizedLocationText(match.district) === normalizedLocationText(proposed.district)
  );
}

export function parseAisheCollegeRows(rows: unknown[][]): AisheCollegeImportResult {
  const headerRowIndex = rows.slice(0, 10).findIndex((row) => {
    const headers = row.map(headerKey);
    return headers.includes("aishecode") && headers.includes("name") && headers.includes("state") && headers.includes("district");
  });
  if (headerRowIndex < 0) throw new Error("This file does not look like the AISHE college directory export.");

  const headers = rows[headerRowIndex].map(headerKey);
  const indexOf = (...keys: string[]) => headers.findIndex((header) => keys.includes(header));
  const codeIndex = indexOf("aishecode");
  const nameIndex = indexOf("name", "collegename", "institutionname");
  const stateIndex = indexOf("state");
  const districtIndex = indexOf("district");
  const typeIndex = indexOf("collegetype", "institutiontype", "type");
  const seenCodes = new Set<string>();
  const records: AisheCollegeImportRecord[] = [];
  let duplicateCodes = 0;
  let incompleteRows = 0;

  for (const row of rows.slice(headerRowIndex + 1)) {
    const aisheCode = text(row[codeIndex]);
    const name = text(row[nameIndex]);
    const state = text(row[stateIndex]);
    const district = text(row[districtIndex]);
    if (![aisheCode, name, state, district].some(Boolean)) continue;
    if (!aisheCode || !name || !state || !district) {
      incompleteRows += 1;
      continue;
    }
    const dedupeKey = aisheCode.toLocaleLowerCase();
    if (seenCodes.has(dedupeKey)) {
      duplicateCodes += 1;
      continue;
    }
    seenCodes.add(dedupeKey);
    records.push({
      aishe_code: aisheCode,
      name,
      state,
      district,
      institution_type: typeIndex < 0 ? null : text(row[typeIndex]) || null,
    });
  }

  return { records, duplicateCodes, incompleteRows };
}