/**
 * U.S. states and territories with U.S. Census Bureau regions. Regions are a fixed
 * definitional mapping (Census Bureau "Census Regions and Divisions of the United States"),
 * not inferred data. Puerto Rico is not assigned to a Census region and is grouped as a
 * territory.
 */
export const STATES: Record<string, { name: string; region: Region }> = {
  AL: { name: "Alabama", region: "South" },
  AK: { name: "Alaska", region: "West" },
  AZ: { name: "Arizona", region: "West" },
  AR: { name: "Arkansas", region: "South" },
  CA: { name: "California", region: "West" },
  CO: { name: "Colorado", region: "West" },
  CT: { name: "Connecticut", region: "Northeast" },
  DE: { name: "Delaware", region: "South" },
  DC: { name: "District of Columbia", region: "South" },
  FL: { name: "Florida", region: "South" },
  GA: { name: "Georgia", region: "South" },
  HI: { name: "Hawaii", region: "West" },
  ID: { name: "Idaho", region: "West" },
  IL: { name: "Illinois", region: "Midwest" },
  IN: { name: "Indiana", region: "Midwest" },
  IA: { name: "Iowa", region: "Midwest" },
  KS: { name: "Kansas", region: "Midwest" },
  KY: { name: "Kentucky", region: "South" },
  LA: { name: "Louisiana", region: "South" },
  ME: { name: "Maine", region: "Northeast" },
  MD: { name: "Maryland", region: "South" },
  MA: { name: "Massachusetts", region: "Northeast" },
  MI: { name: "Michigan", region: "Midwest" },
  MN: { name: "Minnesota", region: "Midwest" },
  MS: { name: "Mississippi", region: "South" },
  MO: { name: "Missouri", region: "Midwest" },
  MT: { name: "Montana", region: "West" },
  NE: { name: "Nebraska", region: "Midwest" },
  NV: { name: "Nevada", region: "West" },
  NH: { name: "New Hampshire", region: "Northeast" },
  NJ: { name: "New Jersey", region: "Northeast" },
  NM: { name: "New Mexico", region: "West" },
  NY: { name: "New York", region: "Northeast" },
  NC: { name: "North Carolina", region: "South" },
  ND: { name: "North Dakota", region: "Midwest" },
  OH: { name: "Ohio", region: "Midwest" },
  OK: { name: "Oklahoma", region: "South" },
  OR: { name: "Oregon", region: "West" },
  PA: { name: "Pennsylvania", region: "Northeast" },
  RI: { name: "Rhode Island", region: "Northeast" },
  SC: { name: "South Carolina", region: "South" },
  SD: { name: "South Dakota", region: "Midwest" },
  TN: { name: "Tennessee", region: "South" },
  TX: { name: "Texas", region: "South" },
  UT: { name: "Utah", region: "West" },
  VT: { name: "Vermont", region: "Northeast" },
  VA: { name: "Virginia", region: "South" },
  WA: { name: "Washington", region: "West" },
  WV: { name: "West Virginia", region: "South" },
  WI: { name: "Wisconsin", region: "Midwest" },
  WY: { name: "Wyoming", region: "West" },
  PR: { name: "Puerto Rico", region: "Territories" },
};

export type Region = "Northeast" | "Midwest" | "South" | "West" | "Territories";
export const REGIONS: Region[] = ["Northeast", "Midwest", "South", "West", "Territories"];

export function regionForState(state: string | null | undefined): Region | null {
  if (!state) return null;
  return STATES[state.toUpperCase()]?.region ?? null;
}

export function stateName(code: string | null | undefined): string | null {
  if (!code) return null;
  return STATES[code.toUpperCase()]?.name ?? null;
}

export function statesInRegion(region: Region): string[] {
  return Object.entries(STATES)
    .filter(([, v]) => v.region === region)
    .map(([k]) => k);
}

/** Resolve a free-text state reference ("California", "CA", "calif") to a USPS code. */
export function resolveState(input: string): string | null {
  const s = input.trim().toLowerCase().replaceAll(".", "");
  if (s.length === 2 && STATES[s.toUpperCase()]) return s.toUpperCase();
  for (const [code, v] of Object.entries(STATES)) if (v.name.toLowerCase() === s) return code;
  return null;
}
