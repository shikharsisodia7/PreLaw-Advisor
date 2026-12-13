import { MAJORS_ANY, majors } from "../builders";
import type { CareerSeed } from "../types";

/** Teaching and research. Requirement notes follow the BLS pages cited. */
export const ACADEMIC_CAREERS: CareerSeed[] = [
  {
    slug: "law-professor",
    organizations: [
      {
        name: "Association of American Law Schools (AALS)",
        url: "https://www.aals.org/",
        focus:
          "Member law schools and their faculty; runs the annual meeting and the faculty recruitment process.",
        readOn: "2026-12-12",
        pageTitle: "Association of American Law Schools",
      },
      {
        name: "Law and Society Association",
        url: "https://www.lawandsociety.org/",
        focus: "Scholars from many disciplines who study law and legal institutions in society.",
        readOn: "2026-12-12",
        pageTitle: "Home | Law & Society Association | For Sociolegal Scholars",
      },
    ],
    title: "Law professor",
    family: "academic",
    pathway: "jd_or_other",
    aliases: [
      "Law teacher",
      "Law faculty",
      "Clinical professor",
      "Legal writing professor",
      "Adjunct law professor",
    ],
    short: "Teaches law students and writes scholarship on how the law works and should work.",
    overview:
      "Law professors teach courses, supervise clinics and write articles and books about the law. Full-time faculty usually combine teaching, research and service to the school; practising lawyers and judges also teach individual courses part time.",
    responsibilities: [
      "Teaching doctrinal, skills or clinical courses",
      "Researching and publishing legal scholarship",
      "Supervising students in clinics or writing projects",
      "Serving on school committees and in the profession",
    ],
    exampleDay:
      "A professor teaches a morning section of Contracts, holds office hours, then spends the afternoon revising a draft article and meeting a student about a seminar paper.",
    employers: ["Law schools", "Universities with legal studies programs", "Research centers"],
    industries: ["Education"],
    educationMinimum: "jd",
    requiresJd: "common",
    requiresLicense: "not_required",
    otherDegree:
      "Some law faculty also hold an LL.M., an S.J.D. or J.S.D., or a Ph.D. in another discipline. These are additional degrees, not substitutes for a J.D. where a school expects one.",
    experience:
      "The Bureau of Labor Statistics gives the example of an active lawyer or judge teaching an evening course at a law school.",
    educationNotes:
      "Law schools set their own hiring requirements, and the J.D. shown is the typical starting point rather than a rule stated by an official source. The Bureau of Labor Statistics notes that postsecondary teachers in general typically need a Ph.D.",
    licensingNotes:
      "Teaching law does not itself require a law license. Faculty who supervise clinic students in client representation or practise law must meet the bar admission rules of their jurisdiction.",
    majorsNote: MAJORS_ANY,
    lawCourses: [
      "Jurisprudence",
      "Seminar with a research paper",
      "Advanced Legal Research",
      "A subject you hope to teach",
    ],
    clinics: ["Any clinic, for teaching clinical courses later"],
    internships: ["Research assistant to a professor", "Judicial clerkship after law school"],
    skills: ["Teaching and explanation", "Original research", "Scholarly writing"],
    progression: [
      "Practice, clerkship or fellowship",
      "Assistant or visiting professor",
      "Associate and full professor",
    ],
    settings: ["academia"],
    related: ["academic-legal-researcher", "judicial-law-clerk", "law-librarian"],
    areas: ["constitutional-law", "litigation"],
    sources: ["bls_postsecondary", "onet_law_teachers"],
    soc: "law_teachers",
  },
  {
    slug: "academic-legal-researcher",
    organizations: [
      {
        name: "Law and Society Association",
        url: "https://www.lawandsociety.org/",
        focus: "Scholars from many disciplines who study law and legal institutions in society.",
        readOn: "2026-12-12",
        pageTitle: "Home | Law & Society Association | For Sociolegal Scholars",
      },
      {
        name: "Association of American Law Schools (AALS)",
        url: "https://www.aals.org/",
        focus:
          "Member law schools and their faculty; runs the annual meeting and the faculty recruitment process.",
        readOn: "2026-12-12",
        pageTitle: "Association of American Law Schools",
      },
    ],
    title: "Academic legal researcher",
    family: "academic",
    pathway: "jd_or_other",
    aliases: [
      "Legal scholar",
      "Research fellow",
      "Socio-legal researcher",
      "Empirical legal researcher",
    ],
    short:
      "Studies law and legal institutions as research, often across law and another discipline.",
    overview:
      "Academic legal researchers study how laws, courts and legal institutions work, often using methods from history, economics, sociology or data science. They work at universities, research centers and policy institutes. No official government occupation corresponds to this role, so no wage figure is shown.",
    responsibilities: [
      "Designing and carrying out research projects on legal questions",
      "Collecting and analysing data or historical sources",
      "Publishing articles, reports and books",
      "Presenting findings to scholars and policymakers",
    ],
    exampleDay:
      "A research fellow cleans a dataset of court decisions in the morning, meets co-authors to discuss findings and spends the afternoon drafting a section of a working paper.",
    employers: [
      "Universities and law schools",
      "Research centers and institutes",
      "Government research offices",
    ],
    industries: ["Education", "Government", "Nonprofit"],
    educationMinimum: "graduate",
    requiresJd: "not_required",
    requiresLicense: "not_required",
    otherDegree:
      "Researchers hold a J.D., a Ph.D. in law or another discipline, an S.J.D./J.S.D., or a combination. None of these by itself qualifies someone to practise law.",
    educationNotes:
      "Employers set their own requirements. The Bureau of Labor Statistics notes that postsecondary teachers typically need a Ph.D., which applies to researchers who also hold faculty posts.",
    licensingNotes:
      "No law license is required for research. Practising law would require bar admission.",
    majorsNote: majors(
      "Economics, history, sociology, political science and statistics are useful.",
    ),
    lawCourses: ["Empirical Methods in Law", "Law and Economics", "Legal History", "Jurisprudence"],
    clinics: [],
    internships: [
      "Research assistant position at a law school or center",
      "Fellowship at a policy institute",
    ],
    skills: ["Research design", "Data or archival analysis", "Academic writing"],
    progression: [
      "Research assistant or doctoral student",
      "Postdoctoral or research fellow",
      "Faculty or senior researcher",
    ],
    settings: ["academia", "policy"],
    related: ["law-professor", "policy-analyst", "law-librarian"],
    areas: ["constitutional-law", "administrative-regulatory-law"],
    sources: ["bls_postsecondary"],
  },
];
