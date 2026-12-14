import type { DemographicGroup } from "@/db/schema";

/** The ABA's own names for the 509 "J.D. Enrollment and Ethnicity" groups. */
export const DEMOGRAPHIC_GROUP_LABELS: Record<DemographicGroup, string> = {
  hispanic: "Hispanic of any race",
  american_indian: "American Indian or Alaska Native",
  asian: "Asian",
  black: "Black or African American",
  native_hawaiian: "Native Hawaiian or Other Pacific Islander",
  multiracial: "Two or more races",
  people_of_color: "Total people of color",
  white: "White",
  nonresident: "Nonresident",
  unknown: "Race and ethnicity unknown",
  total: "All J.D. students",
};

/**
 * Groups the directory's share filter can use: the ABA's people-of-color subtotal, women (the
 * gender column of the all-students row) and each race and ethnicity category. "Unknown" is
 * left out: a share of unknowns says nothing about who is enrolled.
 */
export const SHARE_GROUPS = [
  "people_of_color",
  "women",
  "hispanic",
  "american_indian",
  "asian",
  "black",
  "native_hawaiian",
  "multiracial",
  "white",
  "nonresident",
] as const;
export type ShareGroup = (typeof SHARE_GROUPS)[number];

export function isShareGroup(v: string | undefined): v is ShareGroup {
  return v !== undefined && (SHARE_GROUPS as readonly string[]).includes(v);
}

/** Option and chip names for the share filter. */
export const SHARE_GROUP_LABELS: Record<ShareGroup, string> = {
  people_of_color: "People of color",
  women: "Women",
  hispanic: DEMOGRAPHIC_GROUP_LABELS.hispanic,
  american_indian: DEMOGRAPHIC_GROUP_LABELS.american_indian,
  asian: DEMOGRAPHIC_GROUP_LABELS.asian,
  black: DEMOGRAPHIC_GROUP_LABELS.black,
  native_hawaiian: DEMOGRAPHIC_GROUP_LABELS.native_hawaiian,
  multiracial: DEMOGRAPHIC_GROUP_LABELS.multiracial,
  white: DEMOGRAPHIC_GROUP_LABELS.white,
  nonresident: DEMOGRAPHIC_GROUP_LABELS.nonresident,
};
