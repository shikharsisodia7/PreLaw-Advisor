import { ordinal } from "@/lib/compare";

/**
 * Career settings: WHERE a lawyer works. Kept apart from areas of law (WHAT the work is
 * about). "Corporate law" is an area; "large firm" is a setting. An applicant may choose
 * several of each, and neither is used to predict or recommend anything.
 */
export const CAREER_SETTINGS = [
  { key: "large_firm", label: "Large law firm" },
  { key: "small_mid_firm", label: "Small or mid-size firm" },
  { key: "solo", label: "Solo practice" },
  { key: "in_house", label: "In-house legal department" },
  { key: "government", label: "Government" },
  { key: "prosecution", label: "Prosecution" },
  { key: "public_defender", label: "Public defender" },
  { key: "public_interest", label: "Public interest or nonprofit" },
  { key: "judiciary_clerkship", label: "Judiciary or clerkship" },
  { key: "academia", label: "Academia" },
  { key: "policy", label: "Policy" },
  { key: "military_jag", label: "Military (JAG)" },
  { key: "compliance", label: "Compliance or legal operations" },
  { key: "undecided", label: "Undecided" },
] as const;

export type CareerSettingKey = (typeof CAREER_SETTINGS)[number]["key"];

export const CAREER_SETTING_KEYS: ReadonlySet<string> = new Set(CAREER_SETTINGS.map((s) => s.key));

export function careerSettingLabel(key: string): string {
  return CAREER_SETTINGS.find((s) => s.key === key)?.label ?? key;
}

/** Labels offered by the checklist that preceded this taxonomy, mapped to settings. */
export const LEGACY_CAREER_INTERESTS: Record<string, CareerSettingKey> = {
  "Public interest": "public_interest",
  Government: "government",
  "Big Law": "large_firm",
  "Small / mid-size firm": "small_mid_firm",
  "Judicial clerkship": "judiciary_clerkship",
  "Business / in-house": "in_house",
  Academia: "academia",
  Policy: "policy",
  Undecided: "undecided",
};

export function migrateLegacyCareerInterests(values: readonly string[]): CareerSettingKey[] {
  const out = new Set<CareerSettingKey>();
  for (const v of values) {
    const k = LEGACY_CAREER_INTERESTS[v];
    if (k) out.add(k);
  }
  return [...out].sort(ordinal);
}

export const FORMAT_PREFERENCES = [
  { key: "full_time", label: "Full-time" },
  { key: "part_time", label: "Part-time or evening" },
  { key: "distance", label: "Online or hybrid" },
] as const;

export const FORMAT_PREFERENCE_KEYS: ReadonlySet<string> = new Set(
  FORMAT_PREFERENCES.map((f) => f.key),
);
