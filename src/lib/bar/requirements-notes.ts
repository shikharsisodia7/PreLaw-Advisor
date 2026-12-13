import type { BarFactField } from "./requirements";

/**
 * Hand-written notes that add what NCBE's supplemental remarks say to a fact, in this site's own
 * words. Each was read from the desktop remarks on the chart named by the fact's source, on
 * 2026-12-12. Keys are `CODE:field`.
 */
export const BAR_FACT_NOTES: Record<string, string> = {
  // How long an MPRE score is accepted (Charts 6 and 10).
  "AL:mpre_validity":
    "A passing score is valid for 36 months from the MPRE date. For UBE score transfer, the MPRE may be no more than 36 months older than the transferred UBE score.",
  "AK:mpre_validity": "The score must be from no more than 8 years before the Alaska application.",
  "AZ:mpre_validity":
    "Within 8 years of passing the bar exam (or of a score-transfer application), or within the period for taking the oath afterwards.",
  "AR:mpre_validity":
    "Taken within 3 years before you sit the bar exam, or within 1 year after the exam you pass.",
  "CO:mpre_validity":
    "Valid 5 years before the application if you are admitted elsewhere, 2 years if not. For admission on motion it is 5 years, waived for lawyers with 15 or more years of practice who took the MPRE before.",
  "CT:mpre_validity":
    "Within 4 years before or 1 year after you file the Connecticut application. A qualifying law school course in professional responsibility can replace the MPRE.",
  "ID:mpre_validity":
    "Before the Idaho exam or score transfer, or within the next two MPRE administrations after it.",
  "IN:mpre_validity":
    "Within 2 years before or after you pass the UBE in Indiana. For score transfer, no earlier than 2 years before the UBE that produced the transferred score.",
  "KS:mpre_validity":
    "The passing score must be reported before you sit the Kansas exam or file for admission (by January 15 for February and June 15 for July).",
  "KY:mpre_validity":
    "A passing score of 80 does not expire, but you need it before you may sit the bar exam.",
  "ME:mpre_validity":
    "Within 15 years before admission (by exam) or before filing (by UBE score transfer).",
  "MD:mpre_validity":
    "No more than 3 years before you file the notice to sit the exam or transfer a UBE score. No age limit if you are already admitted in good standing elsewhere in the U.S.",
  "MA:mpre_validity":
    "You must pass it before you apply: the score report is a filing requirement.",
  "MO:mpre_validity":
    "Proof of a passing score is due within 1 year after notice that you passed the bar exam.",
  "MT:mpre_validity":
    "No earlier than 3 years before the Montana exam you sit, and no later than 9 months after you pass it.",
  "NE:mpre_validity": "Accepted for up to 5 years from the score release date.",
  "NJ:mpre_validity": "A law school course on ethics can be used instead of the MPRE.",
  "NY:mpre_validity":
    "Valid for 4 years from the date you took the MPRE. You can take it before or after the bar exam.",
  "NC:mpre_validity":
    "Within 24 months before the first day of the bar exam you pass, or within 12 months after.",
  "ND:mpre_validity":
    "No older than 5 years when the exam application is received (7 years for admission on motion).",
  "OK:mpre_validity": "NCBE notes that scores are valid without time limit.",
  "OR:mpre_validity":
    "Within 36 months before you apply or while the application is pending, unless you have practiced for at least 12 months in another jurisdiction that requires the MPRE.",
  "RI:mpre_validity":
    "Within 5 years before the exam application deadline, or before the petition for admission by UBE score transfer.",
  "SC:mpre_validity": "Taken within 3 years of the date the application is filed.",
  "TN:mpre_validity":
    "Valid for 2 years from the MPRE date. A lawyer in good standing elsewhere may use an expired score of 82 or higher.",
  "VT:mpre_validity":
    "No sooner than 3 years before you first sit the UBE and no later than 1 year after you pass. For score transfer, from 5 years before to 1 year after the application.",
  "WA:mpre_validity": "No more than 3 years before, or 40 months after, the UBE you pass.",
  "WV:mpre_validity": "Within 36 months of the bar exam you pass.",
  "VI:mpre_validity":
    "Scores from another jurisdiction are accepted if they are no more than 3 years old.",
  "CA:mpre_validity":
    "You may take the MPRE any time after you finish the first year of law study.",
  "DE:mpre_validity":
    "Within 4 years before and 1 year after the year you pass the Delaware bar exam.",
  "FL:mpre_validity": "Within 25 months of the exam administration you pass.",
  "HI:mpre_validity":
    "Passed no earlier than 2 years before the Hawaii exam, and reported within 1 year after notice that you passed.",
  "LA:mpre_validity":
    "Valid for 5 years from the MPRE date. Lawyers admitted elsewhere in the last 5 years who passed the MPRE there and kept up CLE can be treated as meeting the requirement.",
  "MS:mpre_validity": "Within 24 months before or 1 year after the Mississippi exam you pass.",
  "NV:mpre_validity":
    "No earlier than 3 years before and no later than 3 years after the year you pass the Lawyering Performance Exam.",
  "SD:mpre_validity": "Within 28 months before the next scheduled exam.",
  "VA:mpre_validity":
    "Any time before your passing Virginia bar exam score expires (5 years after the exam).",
  "GU:mpre_validity": "Within 3 years before or after the bar exam date.",
  "MP:mpre_validity": "Within 3 years before or 6 months after the bar exam.",
  "PW:mpre_validity": "Within 5 years before and 1 year after the year you pass the Palau exam.",

  // Who conducts character and fitness, and when (Chart 2).
  "AL:character_fitness":
    "The Alabama State Bar's Committee on Character and Fitness decides. Exam applicants are usually certified before the exam; if a hearing is needed, it is held only after you pass.",
  "AZ:character_fitness":
    "The Arizona Supreme Court's Committee on Character and Fitness reviews every application and recommends a decision to the Court.",
  "AR:character_fitness":
    "Where an application raises issues, the investigation is finished after you have passed the bar exam and the MPRE.",
  "CO:character_fitness":
    "The Office of Attorney Admissions reviews applications. You file the character and fitness application with the exam application; the decision comes after you pass.",
  "DC:character_fitness":
    "You file character and fitness information with the exam application; the review finishes after you pass the exam and the MPRE.",
  "FL:character_fitness":
    "You file the character and fitness application with the exam application; the investigation need not be finished before the exam.",
  "GA:character_fitness":
    "The Board to Determine Fitness of Bar Applicants, separate from the Board of Bar Examiners, decides; both boards must certify you to the Supreme Court.",
  "IL:character_fitness":
    "A committee appointed by the Supreme Court decides. Applicants with felony convictions or some disciplinary histories must be approved before the exam; others may sit first.",
  "IN:character_fitness":
    "The Supreme Court's Committee on Character and Fitness interviews each applicant and reports to the Board of Law Examiners, which decides.",
  "KS:character_fitness":
    "If you sit the exam while an investigation is open, your score is held until you are approved.",
  "KY:character_fitness": "The Character and Fitness Committee decides eligibility.",
  "MD:character_fitness":
    "Character Committees appointed by the Supreme Court of Maryland investigate, interview and recommend to the State Board of Law Examiners.",
  "MA:character_fitness":
    "The investigation starts when you file the petition for admission and finishes before exam results are released.",
  "MS:character_fitness":
    "A Committee on Character and Fitness appointed by the Board of Bar Admissions reviews and recommends; the Board decides.",
  "MO:character_fitness":
    "The investigation starts when a complete application is filed and need not be finished before the exam.",
  "MT:character_fitness":
    "The Character & Fitness Commission, separate from the Board of Bar Examiners, evaluates every applicant.",
  "NE:character_fitness":
    "All decisions wait until after the bar exam, so conduct at the exam can be considered.",
  "NY:character_fitness":
    "Applications are handled by one of the four Appellate Division departments.",
  "ND:character_fitness":
    "The investigation runs alongside the exam application and need not be finished before the exam.",
  "OH:character_fitness":
    "Local bar association admissions committees recommend; the Board of Commissioners on Character and Fitness, separate from the Board of Bar Examiners, decides.",
  "PA:character_fitness":
    "The investigation starts when the application is accepted; a final review follows the exam.",
  "RI:character_fitness":
    "The Supreme Court's Committee on Character and Fitness decides, starting with one-on-one interviews before the exam.",
  "SD:character_fitness": "No decision is made until you pass the bar exam.",
  "TN:character_fitness":
    "The NCBE application, its release forms and NCBE's investigation fee must be submitted by Tennessee's final application deadline.",
  "UT:character_fitness":
    "The Utah State Bar's Character and Fitness Committee reviews every application.",
  "VT:character_fitness": "The Character and Fitness Committee evaluates applicants.",
  "VA:character_fitness":
    "The Character and Fitness Committee recommends; the Board keeps the final decision.",
  "WA:character_fitness": "The Washington Supreme Court makes the final decision.",
  "WV:character_fitness":
    "A District Character Committee investigates, interviews each applicant and reports to the Board of Law Examiners.",
  "WI:character_fitness":
    "One application covers the exam and character and fitness. The investigation starts before the exam and finishes after you pass.",
  "WY:character_fitness":
    "You file the character and fitness application with the exam application; the decision comes after you pass.",
  "VI:character_fitness":
    "The Committee of Bar Examiners decides. You file NCBE's character and fitness application when you apply, and may sit the exam before approval.",
  "PW:character_fitness":
    "Applicants provide a certificate of good standing from each bar they belong to or, if never admitted, a letter from their law school dean on their character.",

  // Legal education (Chart 3).
  "AZ:education":
    "From October 15, 2026, graduates of Grand Canyon University College of Law who meet the Arizona Supreme Court's education rules may sit the exam. Other non-ABA graduates need 3 of the last 5 years in practice elsewhere.",
  "CA:education":
    "Study at an unaccredited California school or by law office study takes 4 years and the First-Year Law Students' Examination. Graduates of schools accredited by California's Committee of Bar Examiners qualify on graduation.",
  "CT:education":
    "Graduates of two non-ABA schools named by the Bar Examining Committee may apply (Massachusetts School of Law; Purdue Global Law School for 2024 graduates on). Lawyers admitted elsewhere for 10 or more years may also qualify.",
  "FL:education":
    "Since October 1, 2026, graduates of law schools accredited as Florida's rule 4-13.2 defines may sit the exam. LL.M. holders with practice elsewhere may qualify through a review of their work product.",
  "IN:education":
    "The Board may waive its standard rule for some non-ABA U.S. graduates, and for foreign-educated applicants with an American-law graduate degree from an ABA-approved law school.",
  "KY:education":
    "Non-ABA graduates may apply, but the Board must review and approve their education first.",
  "MI:education": "Non-ABA graduates need a waiver from the Board before they may sit the exam.",
  "NY:education":
    "Law office study is allowed after one year at an ABA-approved law school. Non-ABA graduates need 5 years of practice in the last 7 where admitted.",
  "OH:education":
    "The J.D. or LL.B. must be from a school approved, when the degree was earned, by an accreditor recognized by the U.S. Department of Education.",
  "TN:education":
    "A J.D. from a school accredited by one of Tennessee's Approved Accreditors qualifies; some state-approved schools elsewhere may also qualify if their education is equivalent.",
  "TX:education":
    "Texas's list of Court-approved law schools currently includes every ABA-approved school.",
  "WA:education": "Law office study means Washington's Law Clerk Program.",

  // Foreign legal education (Chart 4).
  "CA:foreign_education":
    "Each foreign graduate's education is evaluated. Those admitted to practice in their own jurisdiction need no extra study; others need an LL.M. or a further year of study at an ABA-approved or California-accredited school.",
  "DE:foreign_education":
    "Applicants must be admitted in good standing elsewhere in the U.S. and found qualified by the Board.",
  "FL:foreign_education":
    "Foreign-educated applicants qualify through an LL.M. and practice elsewhere, followed by a review of their work product.",
  "NV:foreign_education":
    "Every route needs certification by the Committee on Functional Equivalency, including the LL.M. route.",
  "NY:foreign_education":
    "The Board of Law Examiners evaluates each transcript and may require a qualifying LL.M. from an ABA-approved law school.",
  "TX:foreign_education":
    "Graduates of non-common-law schools must be authorized to practice and hold a qualifying LL.M.; common-law graduates need a qualifying LL.M. or 3 years of practice.",
};

/**
 * Facts held back for review instead of published, with the reason. The job also holds any
 * fact that contradicts the jurisdiction catalog (see `catalogConflict` in the job).
 */
export const BAR_FACT_HOLDS: Record<string, string> = {};

export const BAR_REVIEWER_PREFIX = "[Claude (AI assistant) - delegated review for the site owner]";

export const noteFor = (code: string, field: BarFactField): string | null =>
  BAR_FACT_NOTES[`${code}:${field}`] ?? null;
