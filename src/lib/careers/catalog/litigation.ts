import { attorney } from "../builders";
import type { CareerSeed } from "../types";

/** Litigation, criminal and dispute resolution roles. */
export const LITIGATION_CAREERS: CareerSeed[] = [
  attorney({
    slug: "prosecutor",
    organizations: [
      {
        name: "National District Attorneys Association (NDAA)",
        url: "https://www.ndaa.org/",
        focus: "State and local prosecutors, with training and resources for prosecution offices.",
        readOn: "2026-12-12",
        pageTitle: "National District Attorneys Association | NDAA",
      },
      {
        name: "Association of Prosecuting Attorneys",
        url: "https://www.apainc.org/",
        focus: "Prosecutors and prosecution teams, with training and technical assistance.",
        readOn: "2026-12-12",
        pageTitle: "Home - Association of Prosecuting Attorneys",
      },
    ],
    title: "Prosecutor",
    family: "litigation",
    aliases: [
      "District attorney",
      "Assistant district attorney",
      "Assistant U.S. attorney",
      "State's attorney",
      "Crown counsel",
    ],
    short:
      "A government lawyer who decides which criminal charges to bring and presents the case in court.",
    overview:
      "Prosecutors represent the public in criminal cases. They review the evidence police gather, decide whether and what to charge, negotiate pleas and try cases before judges and juries. They carry an ethical duty to seek justice rather than simply to win.",
    responsibilities: [
      "Reviewing police reports and deciding on charges",
      "Negotiating plea agreements with defense counsel",
      "Examining witnesses at hearings and trials",
      "Working with victims and law enforcement as a case moves forward",
    ],
    exampleDay:
      "A junior prosecutor covers a morning calendar of arraignments and bail hearings, meets a victim in the afternoon to explain what happens next in a case, and spends the evening preparing direct examinations for a short trial later in the week.",
    employers: [
      "County and city district attorney offices",
      "State attorney general offices",
      "U.S. Attorney's Offices and the Department of Justice",
      "Military justice offices",
    ],
    industries: ["Government", "Criminal justice"],
    lawCourses: [
      "Criminal Law",
      "Criminal Procedure",
      "Evidence",
      "Trial Advocacy",
      "Professional Responsibility",
    ],
    clinics: ["Prosecution clinic", "Criminal justice externship"],
    internships: [
      "Law clerk internship at a district attorney's office",
      "Summer law intern position with a federal prosecutor",
    ],
    skills: [
      "Courtroom advocacy",
      "Judgment about charging and fairness",
      "Managing a heavy caseload",
      "Working with victims and witnesses",
    ],
    progression: [
      "Line prosecutor handling misdemeanors",
      "Felony or specialized unit prosecutor",
      "Supervising attorney, elected prosecutor or judge",
    ],
    settings: ["prosecution", "government"],
    related: ["public-defender", "trial-attorney", "white-collar-attorney"],
    areas: ["criminal-prosecution", "criminal-law", "trial-advocacy"],
    sources: ["doj_entry_level"],
  }),
  attorney({
    slug: "public-defender",
    organizations: [
      {
        name: "National Association for Public Defense (NAPD)",
        url: "https://thenapd.org/",
        focus: "Public defenders and others who work in public defense systems.",
        readOn: "2026-12-12",
        pageTitle: "NAPD",
      },
      {
        name: "National Legal Aid & Defender Association (NLADA)",
        url: "https://www.nlada.org/",
        focus:
          "Civil legal aid programs and public defense providers and the lawyers who work in them.",
        readOn: "2026-12-12",
        pageTitle: "Home | National Legal Aid & Defender Association",
      },
      {
        name: "National Association of Criminal Defense Lawyers (NACDL)",
        url: "https://www.nacdl.org/",
        focus:
          "Private criminal defense lawyers, public defenders and others who defend people accused of crimes.",
        readOn: "2026-12-12",
        pageTitle: "National Association of Criminal Defense Lawyers",
      },
    ],
    title: "Public defender",
    family: "litigation",
    aliases: ["Assistant public defender", "Federal defender", "Indigent defense attorney"],
    short: "Represents people charged with crimes who cannot afford to hire a lawyer.",
    overview:
      "Public defenders are appointed to represent clients who are accused of crimes and cannot pay for counsel. They investigate the facts, challenge the government's evidence, advise clients on pleas and try cases, usually while carrying many matters at once.",
    responsibilities: [
      "Meeting clients, often in custody, and explaining their options",
      "Investigating cases with staff investigators",
      "Filing motions to challenge evidence and charges",
      "Negotiating with prosecutors and trying cases",
    ],
    exampleDay:
      "The day starts with jail visits to two new clients, followed by a suppression hearing in the late morning. After lunch the defender reviews body camera footage with an investigator, then calls a client's family about an upcoming sentencing.",
    employers: [
      "County and state public defender offices",
      "Federal public defender organizations",
      "Nonprofit defender organizations",
    ],
    industries: ["Government", "Criminal justice", "Public interest"],
    lawCourses: ["Criminal Procedure", "Evidence", "Trial Advocacy", "Criminal Law", "Sentencing"],
    clinics: ["Criminal defense clinic", "Juvenile defense clinic"],
    internships: [
      "Law clerk internship at a public defender's office",
      "Summer position with a federal defender organization",
    ],
    skills: [
      "Client counseling",
      "Courtroom advocacy",
      "Investigation",
      "Resilience under heavy caseloads",
    ],
    progression: [
      "Misdemeanor trial attorney",
      "Felony or appellate defender",
      "Supervising attorney, chief defender or judge",
    ],
    settings: ["public_defender", "public_interest", "government"],
    related: ["criminal-defense-attorney", "prosecutor", "legal-aid-attorney"],
    areas: ["criminal-defense", "criminal-law", "trial-advocacy"],
    sources: ["uscourts_careers"],
  }),
  attorney({
    slug: "criminal-defense-attorney",
    organizations: [
      {
        name: "National Association of Criminal Defense Lawyers (NACDL)",
        url: "https://www.nacdl.org/",
        focus:
          "Private criminal defense lawyers, public defenders and others who defend people accused of crimes.",
        readOn: "2026-12-12",
        pageTitle: "National Association of Criminal Defense Lawyers",
      },
    ],
    title: "Criminal defense attorney",
    family: "litigation",
    aliases: ["Criminal defense lawyer", "Defense attorney", "Criminal lawyer"],
    short:
      "Represents people and businesses accused of crimes, from first appearance through trial or appeal.",
    overview:
      "Private criminal defense lawyers are retained or court-appointed to defend people charged with offenses ranging from traffic matters to serious felonies. Many run small practices, so the work combines courtroom advocacy with building and managing a business.",
    responsibilities: [
      "Advising clients on charges, rights and possible outcomes",
      "Investigating facts and interviewing witnesses",
      "Arguing motions and negotiating with prosecutors",
      "Trying cases and handling sentencing hearings",
    ],
    exampleDay:
      "A defense lawyer appears at two short hearings in the morning, meets a prospective client over lunch to discuss a new arrest, and spends the afternoon drafting a motion to exclude a statement taken without proper warnings.",
    employers: [
      "Solo and small criminal defense practices",
      "Mid-size firms with criminal practices",
      "Court appointment panels",
    ],
    industries: ["Criminal justice", "Professional services"],
    lawCourses: [
      "Criminal Procedure",
      "Evidence",
      "Trial Advocacy",
      "Criminal Law",
      "Law Practice Management",
    ],
    clinics: ["Criminal defense clinic", "Innocence or post-conviction clinic"],
    internships: [
      "Clerkship at a criminal defense firm",
      "Internship at a public defender's office",
    ],
    skills: ["Courtroom advocacy", "Client counseling", "Negotiation", "Practice management"],
    progression: [
      "Associate at a defense firm or public defender",
      "Independent practice",
      "Firm owner, judge or appellate specialist",
    ],
    settings: ["solo", "small_mid_firm", "public_defender"],
    related: ["public-defender", "white-collar-attorney", "appellate-attorney"],
    areas: ["criminal-defense", "criminal-law", "post-conviction-innocence"],
  }),
  attorney({
    slug: "appellate-attorney",
    organizations: [
      {
        name: "American Academy of Appellate Lawyers",
        url: "https://www.appellateacademy.org/",
        focus: "Experienced appellate lawyers; membership is by invitation.",
        readOn: "2026-12-12",
        pageTitle: "American Academy of Appellate Lawyers",
      },
    ],
    title: "Appellate attorney",
    family: "litigation",
    aliases: ["Appellate lawyer", "Appellate advocate", "Appeals attorney"],
    short:
      "Asks higher courts to review trial court decisions, mainly through written briefs and oral argument.",
    overview:
      "Appellate lawyers take over a case after a trial court rules. They study the record, identify legal errors worth raising, write briefs and argue before panels of judges. The work is research- and writing-intensive and rewards clear thinking about how legal rules develop.",
    responsibilities: [
      "Reviewing trial records to identify issues for appeal",
      "Researching and writing appellate briefs",
      "Preparing for and presenting oral argument",
      "Advising trial lawyers on preserving issues for review",
    ],
    exampleDay:
      "Most of the day goes to drafting the argument section of an opening brief. In the afternoon the lawyer runs a practice argument with colleagues who play the judges, then answers a trial team's question about preserving an objection.",
    employers: [
      "Appellate groups in law firms",
      "Government appellate and solicitor general offices",
      "Public defender appellate units",
      "Advocacy organizations",
    ],
    industries: ["Professional services", "Government"],
    lawCourses: [
      "Appellate Advocacy",
      "Federal Courts",
      "Constitutional Law",
      "Legal Writing",
      "Civil Procedure",
    ],
    clinics: ["Appellate advocacy clinic", "Supreme Court or federal appeals clinic"],
    internships: [
      "Judicial internship at an appellate court",
      "Summer position in a firm's appellate group",
    ],
    skills: [
      "Persuasive legal writing",
      "Legal research",
      "Oral argument",
      "Synthesizing complex records",
    ],
    progression: [
      "Judicial law clerk or litigation associate",
      "Appellate associate or staff attorney",
      "Appellate partner, solicitor general's office or judge",
    ],
    settings: ["large_firm", "government", "public_defender", "public_interest"],
    related: ["judicial-law-clerk", "commercial-litigator", "civil-rights-attorney"],
    areas: ["appellate-practice", "litigation", "constitutional-law"],
  }),
  attorney({
    slug: "white-collar-attorney",
    organizations: [
      {
        name: "National Association of Criminal Defense Lawyers (NACDL)",
        url: "https://www.nacdl.org/",
        focus:
          "Private criminal defense lawyers, public defenders and others who defend people accused of crimes.",
        readOn: "2026-12-12",
        pageTitle: "National Association of Criminal Defense Lawyers",
      },
      {
        name: "Association of Certified Fraud Examiners (ACFE)",
        url: "https://www.acfe.com/",
        focus: "Fraud examiners and investigators, with a professional certification.",
        readOn: "2026-12-12",
        pageTitle: "Association of Certified Fraud Examiners",
      },
    ],
    title: "White-collar defense and investigations attorney",
    family: "litigation",
    aliases: ["White-collar lawyer", "Investigations attorney", "Government investigations lawyer"],
    short:
      "Defends companies and individuals in fraud and regulatory investigations and related prosecutions.",
    overview:
      "White-collar lawyers represent organizations and people facing government investigations into fraud, bribery, securities violations and similar conduct. They also run internal investigations for companies that suspect wrongdoing, and many have prior experience as prosecutors.",
    responsibilities: [
      "Running internal investigations and interviewing employees",
      "Responding to subpoenas and government document requests",
      "Negotiating with prosecutors and regulators",
      "Defending clients at trial when charges are brought",
    ],
    exampleDay:
      "A white-collar associate prepares an outline for an employee interview in an internal investigation, reviews documents flagged by a search tool, and joins a partner's call with prosecutors about the scope of a subpoena.",
    employers: [
      "Large law firms",
      "Litigation boutiques",
      "Federal and state prosecutor offices",
      "Corporate compliance departments",
    ],
    industries: ["Finance", "Health care", "Technology"],
    lawCourses: [
      "White Collar Crime",
      "Criminal Procedure",
      "Evidence",
      "Securities Regulation",
      "Corporate Compliance",
    ],
    clinics: ["Criminal defense clinic", "Prosecution externship"],
    internships: [
      "Summer associate position in an investigations group",
      "Internship with a federal prosecutor",
    ],
    skills: [
      "Investigation and interviewing",
      "Discretion",
      "Persuasive writing",
      "Managing large document reviews",
    ],
    progression: [
      "Litigation associate or prosecutor",
      "Senior associate or supervising prosecutor",
      "Partner, chief compliance officer or general counsel",
    ],
    settings: ["large_firm", "prosecution", "in_house"],
    related: ["prosecutor", "securities-attorney", "compliance-officer"],
    areas: ["white-collar-investigations", "criminal-law", "corporate-compliance"],
  }),
  attorney({
    slug: "trial-attorney",
    organizations: [
      {
        name: "American Association for Justice (AAJ)",
        url: "https://www.justice.org/",
        focus:
          "Trial lawyers who represent people injured or harmed, mostly plaintiffs in civil cases.",
        readOn: "2026-12-12",
        pageTitle: "Home | AAJ",
      },
      {
        name: "DRI",
        url: "https://www.dri.org/",
        focus:
          "Civil defense lawyers and in-house counsel who defend businesses and individuals in litigation.",
        readOn: "2026-12-12",
        pageTitle: "DRI | Association of Lawyers Defending Business",
      },
      {
        name: "Federation of Defense & Corporate Counsel (FDCC)",
        url: "https://www.thefederation.org/",
        focus: "Civil defense lawyers, insurance counsel and corporate counsel.",
        readOn: "2026-12-12",
        pageTitle: "Home",
      },
    ],
    title: "Civil trial attorney",
    family: "litigation",
    aliases: ["Trial lawyer", "Civil litigator", "Courtroom attorney"],
    short:
      "Takes civil disputes to hearings and trial, presenting evidence and witnesses before judges and juries.",
    overview:
      "Civil trial lawyers focus on the courtroom stage of disputes. They prepare cases for trial, pick juries, examine witnesses and argue to the fact-finder. Many cases settle, so trial lawyers also spend much of their time evaluating risk and negotiating.",
    responsibilities: [
      "Developing a case theory and trial plan",
      "Taking and defending depositions",
      "Preparing exhibits and examining witnesses at trial",
      "Negotiating settlements and attending mediations",
    ],
    exampleDay:
      "Two weeks before trial, the attorney spends the morning finalizing an exhibit list, meets an expert witness to rehearse testimony in the afternoon and drafts proposed jury instructions in the evening.",
    employers: [
      "Litigation firms of every size",
      "Plaintiff-side trial practices",
      "Government litigation units",
    ],
    industries: ["Professional services", "Insurance", "Government"],
    lawCourses: [
      "Trial Advocacy",
      "Evidence",
      "Civil Procedure",
      "Pretrial Litigation",
      "Remedies",
    ],
    clinics: ["Civil litigation clinic", "Trial advocacy program"],
    internships: [
      "Summer associate position in a litigation group",
      "Judicial internship at a trial court",
    ],
    skills: [
      "Oral advocacy",
      "Storytelling with evidence",
      "Thinking on one's feet",
      "Negotiation",
    ],
    progression: [
      "Litigation associate",
      "Senior trial associate",
      "Partner, firm founder or judge",
    ],
    settings: ["small_mid_firm", "large_firm", "solo", "government"],
    related: ["commercial-litigator", "personal-injury-attorney", "appellate-attorney"],
    areas: ["trial-advocacy", "litigation"],
  }),
  {
    slug: "arbitrator",
    organizations: [
      {
        name: "Chartered Institute of Arbitrators (Ciarb)",
        url: "https://www.ciarb.org/",
        focus:
          "Arbitrators, mediators and other dispute resolution practitioners, with professional qualifications.",
        readOn: "2026-12-12",
        pageTitle: "Ciarb | Home",
      },
      {
        name: "National Academy of Distinguished Neutrals (NADN)",
        url: "https://www.nadn.org/",
        focus: "Attorney mediators and arbitrators who handle civil and commercial disputes.",
        readOn: "2026-12-12",
        pageTitle: "National Academy of Distinguished Neutrals",
      },
    ],
    title: "Arbitrator",
    family: "litigation",
    pathway: "jd_or_other",
    aliases: ["Neutral", "Arbitration panelist", "Labor arbitrator"],
    short:
      "A neutral decision-maker who hears a private dispute and issues a decision outside of court.",
    overview:
      "Arbitrators resolve disputes that the parties have agreed to take out of the court system. They manage the exchange of evidence, hold hearings, weigh testimony and documents, and issue a written award. Many arbitrators come to the work after careers as lawyers or industry specialists.",
    responsibilities: [
      "Setting schedules and ruling on procedural disputes",
      "Conducting hearings and questioning witnesses when needed",
      "Weighing evidence and applying the governing rules or contract",
      "Writing reasoned awards",
    ],
    exampleDay:
      "An arbitrator holds a short video conference to settle a disagreement over document exchange, reads pre-hearing briefs in the afternoon and spends the evening drafting the reasoning section of an award in a contract dispute heard last month.",
    employers: [
      "Independent practice as a neutral",
      "Arbitration and mediation provider organizations",
      "Labor and employment dispute panels",
    ],
    industries: ["Professional services", "Labor relations", "Finance"],
    educationMinimum: "bachelor",
    requiresJd: "common",
    requiresLicense: "not_required",
    educationNotes:
      "The Bureau of Labor Statistics says arbitrators typically need at least a bachelor's degree at the entry level, and that some positions require a law degree. Many arbitrators are former lawyers or judges, but a J.D. is not universal.",
    licensingNotes:
      "There is no national license for arbitrators, mediators and conciliators. Some states require arbitrators to be certified to work on certain types of cases, and qualifications, standards and training hours vary by state or by court. Arbitrators who are also lawyers keep their bar admission separately.",
    experience: "BLS notes that arbitrators typically shadow or assist an experienced supervisor.",
    majorsNote:
      "No particular major is required. Study that builds analysis, writing and subject knowledge (for example business, labor relations or engineering) is useful preparation, not a prerequisite.",
    lawCourses: [
      "Arbitration",
      "Alternative Dispute Resolution",
      "Evidence",
      "Contracts",
      "Labor Law",
    ],
    clinics: ["Dispute resolution clinic"],
    internships: [
      "Internship with an arbitration provider organization",
      "Externship in a court ADR program",
    ],
    skills: ["Impartiality", "Careful listening", "Reasoned writing", "Managing a hearing"],
    progression: [
      "Practice as a lawyer or industry specialist",
      "Admission to an arbitration panel",
      "Full-time neutral or panel chair",
    ],
    settings: ["solo", "small_mid_firm"],
    related: ["mediator", "dispute-resolution-case-manager", "judge"],
    areas: ["alternative-dispute-resolution", "labor-law"],
    sources: ["bls_arbitrators", "onet_arbitrators"],
    soc: "arbitrators",
    laborNote:
      "BLS reports arbitrators, mediators and conciliators as one occupation, so this figure is not specific to arbitrators.",
  },
  {
    slug: "mediator",
    organizations: [
      {
        name: "National Academy of Distinguished Neutrals (NADN)",
        url: "https://www.nadn.org/",
        focus: "Attorney mediators and arbitrators who handle civil and commercial disputes.",
        readOn: "2026-12-12",
        pageTitle: "National Academy of Distinguished Neutrals",
      },
      {
        name: "International Mediation Institute (IMI)",
        url: "https://imimediation.org/",
        focus: "Mediators worldwide, with standards for mediator competency.",
        readOn: "2026-12-12",
        pageTitle: "The International Mediation Institute",
      },
      {
        name: "Chartered Institute of Arbitrators (Ciarb)",
        url: "https://www.ciarb.org/",
        focus:
          "Arbitrators, mediators and other dispute resolution practitioners, with professional qualifications.",
        readOn: "2026-12-12",
        pageTitle: "Ciarb | Home",
      },
    ],
    title: "Mediator",
    family: "litigation",
    pathway: "jd_or_other",
    aliases: ["Conciliator", "Neutral facilitator", "Family mediator", "Community mediator"],
    short:
      "A neutral who helps people in a dispute reach their own agreement without imposing a decision.",
    overview:
      "Mediators guide parties through a structured conversation about their dispute. Unlike a judge or arbitrator, a mediator does not decide who is right. The aim is to help the parties understand each other's interests and settle on terms they can accept.",
    responsibilities: [
      "Explaining the mediation process and ground rules",
      "Meeting with parties together and separately",
      "Helping parties identify interests and settlement options",
      "Recording the terms of any agreement the parties reach",
    ],
    exampleDay:
      "A mediator spends the morning on a workplace dispute, moving between two conference rooms as offers are exchanged. In the afternoon she runs a short session for neighbors referred by a community program and writes up the agreement they reach.",
    employers: [
      "Independent mediation practices",
      "Court-connected mediation programs",
      "Community mediation centers",
      "Government agencies with dispute resolution programs",
    ],
    industries: ["Professional services", "Government", "Nonprofit"],
    educationMinimum: "bachelor",
    requiresJd: "not_required",
    requiresLicense: "not_required",
    educationNotes:
      "The Bureau of Labor Statistics says mediators typically need at least a bachelor's degree at the entry level, and that some positions require a law degree.",
    licensingNotes:
      "There is no national license for mediators. Some states require mediators to be certified to work on certain types of cases, and qualifications, standards and the number of training hours required vary by state or by court.",
    experience:
      "BLS notes that mediators typically shadow or assist an experienced supervisor when starting out.",
    majorsNote:
      "No particular major is required. Psychology, communication, social work and conflict studies can be useful preparation, not prerequisites.",
    lawCourses: [
      "Mediation",
      "Negotiation",
      "Alternative Dispute Resolution",
      "Family Law",
      "Professional Responsibility",
    ],
    clinics: ["Mediation clinic", "Community dispute resolution clinic"],
    internships: [
      "Internship at a community mediation center",
      "Externship in a court mediation program",
    ],
    skills: [
      "Active listening",
      "Neutrality",
      "Managing emotion in the room",
      "Creative problem-solving",
    ],
    progression: [
      "Volunteer or co-mediator",
      "Independent or program mediator",
      "Senior mediator, trainer or program director",
    ],
    settings: ["solo", "public_interest", "government"],
    related: ["arbitrator", "dispute-resolution-case-manager", "family-law-attorney"],
    areas: ["alternative-dispute-resolution"],
    sources: ["bls_arbitrators", "onet_arbitrators"],
    soc: "arbitrators",
    laborNote:
      "BLS reports arbitrators, mediators and conciliators as one occupation, so this figure is not specific to mediators.",
  },
];
