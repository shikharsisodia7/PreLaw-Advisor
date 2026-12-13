import { attorney, EMPLOYER_SET_EDUCATION, NO_LAW_LICENSE } from "../builders";
import type { CareerSeed } from "../types";

/** Public service, government and advocacy roles. */
export const PUBLIC_CAREERS: CareerSeed[] = [
  attorney({
    slug: "government-attorney",
    organizations: [
      {
        name: "International Municipal Lawyers Association (IMLA)",
        url: "https://imla.org/",
        focus: "City and county attorneys and other lawyers who practise local government law.",
        readOn: "2026-12-12",
        pageTitle: "IMLA - Advancing Excellence in the Practice of Local Government Law",
      },
      {
        name: "Federal Bar Association (FBA)",
        url: "https://www.fedbar.org/",
        focus:
          "Lawyers and judges who practise in or before the federal courts and federal agencies.",
        readOn: "2026-12-12",
        pageTitle: "Federal Bar Association – Serving the Federal Legal Community",
      },
    ],
    title: "Government attorney",
    family: "public",
    aliases: [
      "State attorney",
      "City attorney",
      "County counsel",
      "Assistant attorney general",
      "Public sector lawyer",
    ],
    short: "Represents a state, city or county in court and advises its officials and agencies.",
    overview:
      "Government attorneys work for states, counties and cities. They defend the government in lawsuits, advise officials on what the law allows, draft ordinances and regulations, and enforce laws on the public's behalf.",
    responsibilities: [
      "Defending the government in civil lawsuits",
      "Advising elected officials and agency staff",
      "Drafting and reviewing ordinances, regulations and contracts",
      "Bringing enforcement actions in areas such as consumer protection",
    ],
    exampleDay:
      "A city attorney reviews a draft ordinance for a council meeting, advises the planning department on a zoning appeal and spends the afternoon preparing for a hearing in a lawsuit against the city.",
    employers: [
      "State attorney general offices",
      "City and county counsel offices",
      "State agencies",
    ],
    industries: ["Government"],
    lawCourses: [
      "Administrative Law",
      "State and Local Government Law",
      "Constitutional Law",
      "Legislation and Regulation",
      "Civil Procedure",
    ],
    clinics: ["Government lawyering externship", "Civil litigation clinic"],
    internships: [
      "Legal internship in a state attorney general's office",
      "Summer clerkship with a city attorney",
    ],
    skills: ["Public-minded judgment", "Breadth across subjects", "Clear advice to non-lawyers"],
    progression: [
      "Deputy or assistant attorney",
      "Senior or supervising attorney",
      "Division chief or chief counsel",
    ],
    settings: ["government"],
    related: ["federal-agency-attorney", "prosecutor", "legislative-counsel"],
    areas: [
      "government-public-sector-law",
      "municipal-local-government-law",
      "administrative-regulatory-law",
    ],
    sources: ["doj_entry_level"],
  }),
  attorney({
    slug: "federal-agency-attorney",
    organizations: [
      {
        name: "Federal Bar Association (FBA)",
        url: "https://www.fedbar.org/",
        focus:
          "Lawyers and judges who practise in or before the federal courts and federal agencies.",
        readOn: "2026-12-12",
        pageTitle: "Federal Bar Association – Serving the Federal Legal Community",
      },
    ],
    title: "Federal agency attorney",
    family: "public",
    aliases: [
      "Agency counsel",
      "Federal government lawyer",
      "Trial attorney (federal)",
      "General counsel's office attorney",
    ],
    short:
      "Advises a federal agency, writes and defends its rules, and enforces the laws it administers.",
    overview:
      "Federal agency attorneys work in the legal offices of departments and independent agencies. They help write regulations, review agency decisions, enforce statutes and defend the agency when its actions are challenged. Entry-level hiring often runs through structured programs, such as the Department of Justice's Attorney General's Honors Program.",
    responsibilities: [
      "Drafting and reviewing proposed regulations",
      "Investigating and litigating enforcement matters",
      "Advising program offices on statutory authority",
      "Defending agency decisions on review",
    ],
    exampleDay:
      "An agency attorney edits a draft rule in response to public comments, meets investigators about an enforcement case and reviews a legal memo on whether a proposed program fits within the agency's statute.",
    employers: [
      "Federal departments",
      "Independent regulatory agencies",
      "The U.S. Department of Justice",
    ],
    industries: ["Government"],
    lawCourses: [
      "Administrative Law",
      "Legislation and Regulation",
      "Federal Courts",
      "Constitutional Law",
      "Statutory Interpretation",
    ],
    clinics: ["Federal government externship", "Regulatory policy clinic"],
    internships: [
      "Volunteer or summer legal internship at a federal agency",
      "Department of Justice summer law intern position",
    ],
    skills: ["Statutory interpretation", "Writing for decision-makers", "Patience with process"],
    progression: [
      "Attorney-advisor or trial attorney",
      "Senior attorney",
      "Assistant or deputy general counsel",
    ],
    settings: ["government", "policy"],
    related: ["government-attorney", "administrative-law-judge", "antitrust-attorney"],
    areas: ["administrative-regulatory-law", "government-public-sector-law"],
    sources: ["doj_entry_level"],
  }),
  attorney({
    slug: "legislative-counsel",
    organizations: [
      {
        name: "National Conference of State Legislatures (NCSL)",
        url: "https://www.ncsl.org/",
        focus:
          "State legislators and legislative staff, with staff sections for counsel, researchers and clerks.",
        readOn: "2026-12-12",
        pageTitle:
          "Legislative News, Studies and Analysis | National Conference of State Legislatures",
      },
    ],
    title: "Legislative counsel",
    family: "public",
    aliases: ["Bill drafter", "Legislative attorney", "Committee counsel"],
    short: "Drafts bills and advises legislators and committees on the legal effect of proposals.",
    overview:
      "Legislative counsel turn policy ideas into statutory text and explain how proposals would interact with existing law. Some work in nonpartisan drafting offices; others serve as counsel to a committee or a member and help run hearings and negotiations.",
    responsibilities: [
      "Drafting bills and amendments",
      "Analysing how proposals change existing law",
      "Preparing hearing materials and questions",
      "Advising members and staff during negotiations",
    ],
    exampleDay:
      "Legislative counsel redrafts an amendment after a late negotiation, prepares a memo comparing two versions of a bill and briefs committee staff before a hearing the next morning.",
    employers: [
      "Legislative drafting offices",
      "Congressional and state legislative committees",
      "Individual legislators' offices",
    ],
    industries: ["Government"],
    lawCourses: [
      "Legislation and Regulation",
      "Statutory Interpretation",
      "Legislative Drafting",
      "Administrative Law",
      "Constitutional Law",
    ],
    clinics: ["Legislative or policy clinic", "Government externship"],
    internships: [
      "Internship with a legislative committee",
      "Fellowship in a legislative drafting office",
    ],
    skills: ["Precise drafting", "Political awareness", "Working fast under deadlines"],
    progression: [
      "Staff or assistant counsel",
      "Senior or committee counsel",
      "Chief counsel or staff director",
    ],
    settings: ["government", "policy"],
    related: ["legislative-staff", "policy-analyst", "government-relations-lobbyist"],
    areas: ["government-public-sector-law", "administrative-regulatory-law", "constitutional-law"],
  }),
  {
    slug: "legislative-staff",
    organizations: [
      {
        name: "National Conference of State Legislatures (NCSL)",
        url: "https://www.ncsl.org/",
        focus:
          "State legislators and legislative staff, with staff sections for counsel, researchers and clerks.",
        readOn: "2026-12-12",
        pageTitle:
          "Legislative News, Studies and Analysis | National Conference of State Legislatures",
      },
    ],
    title: "Legislative staff member",
    family: "public",
    pathway: "jd_or_other",
    aliases: ["Legislative aide", "Legislative assistant", "Policy staffer", "Committee staff"],
    short:
      "Supports a legislator or committee on policy, constituent issues and the movement of bills.",
    overview:
      "Legislative staff research issues, meet with advocates and constituents, prepare briefing materials and track bills for the legislator or committee they serve. Some hold law degrees, but the role itself is policy and political work rather than the practice of law.",
    responsibilities: [
      "Researching policy issues and preparing briefings",
      "Meeting with advocates, agencies and constituents",
      "Tracking legislation and coordinating with other offices",
      "Drafting talking points, letters and statements",
    ],
    exampleDay:
      "A legislative assistant prepares a one-page brief for the member before a vote, meets two advocacy groups about a pending bill and spends the afternoon answering constituent letters on the same issue.",
    employers: [
      "Members of Congress and state legislators",
      "Legislative committees",
      "Legislative caucuses",
    ],
    industries: ["Government"],
    educationMinimum: "bachelor",
    requiresJd: "not_required",
    requiresLicense: "not_required",
    educationNotes: EMPLOYER_SET_EDUCATION,
    licensingNotes: NO_LAW_LICENSE,
    majorsNote:
      "No particular major is required. Political science, public policy, economics, history and communications are common backgrounds. These are examples of useful preparation, not prerequisites.",
    lawCourses: ["Legislation and Regulation", "Administrative Law", "Constitutional Law"],
    clinics: ["Legislative or policy clinic (for staff who attend law school)"],
    internships: ["Internship in a legislator's office", "Committee internship or fellowship"],
    skills: ["Concise writing", "Relationship building", "Political judgment", "Research"],
    progression: [
      "Staff assistant or legislative correspondent",
      "Legislative assistant",
      "Legislative director or chief of staff",
    ],
    settings: ["government", "policy"],
    related: ["legislative-counsel", "policy-analyst", "government-relations-lobbyist"],
    areas: ["government-public-sector-law", "election-law"],
    sources: ["ncbe_jurisdictions"],
  },
  {
    slug: "policy-analyst",
    organizations: [
      {
        name: "Association for Public Policy Analysis & Management (APPAM)",
        url: "https://www.appam.org/",
        focus: "Researchers, analysts and educators who study and evaluate public policy.",
        readOn: "2026-12-12",
        pageTitle: "Public Policy Analysis & Management | APPAM",
      },
    ],
    title: "Policy analyst",
    family: "public",
    pathway: "jd_or_other",
    aliases: [
      "Public policy analyst",
      "Policy advisor",
      "Legal policy analyst",
      "Policy researcher",
    ],
    short: "Researches public problems and the laws that address them, and recommends changes.",
    overview:
      "Policy analysts study how laws and programs work in practice and recommend improvements. They work in government, think tanks and advocacy organizations, writing reports, analysing data and briefing decision-makers. A law degree helps with legal analysis but the role does not require one.",
    responsibilities: [
      "Researching policy problems and options",
      "Analysing proposed laws and regulations",
      "Writing reports, briefs and public comments",
      "Briefing officials, coalitions and the media",
    ],
    exampleDay:
      "A policy analyst spends the morning on data for a report on eviction filings, drafts public comments on a proposed regulation after lunch and joins a coalition call to plan testimony.",
    employers: [
      "Government agencies and legislatures",
      "Think tanks and research institutes",
      "Advocacy organizations",
    ],
    industries: ["Government", "Nonprofit", "Research"],
    educationMinimum: "bachelor",
    requiresJd: "not_required",
    requiresLicense: "not_required",
    otherDegree:
      "Some policy analysts also hold a graduate degree such as an M.P.P., an M.P.A. or a J.D. None is needed for the role itself.",
    educationNotes: EMPLOYER_SET_EDUCATION,
    licensingNotes: NO_LAW_LICENSE,
    majorsNote:
      "No particular major is required. Public policy, economics, political science, sociology and statistics are common backgrounds. These are examples of useful preparation, not prerequisites.",
    lawCourses: ["Legislation and Regulation", "Administrative Law", "Law and Economics"],
    clinics: ["Policy advocacy clinic (for analysts who attend law school)"],
    internships: [
      "Research internship at a think tank",
      "Policy internship in a government office",
    ],
    skills: ["Research and data analysis", "Clear writing", "Seeing several sides of an issue"],
    progression: [
      "Research assistant or associate",
      "Policy analyst",
      "Senior fellow or policy director",
    ],
    settings: ["policy", "government", "public_interest"],
    related: ["legislative-staff", "legislative-counsel", "academic-legal-researcher"],
    areas: ["government-public-sector-law", "administrative-regulatory-law", "public-interest-law"],
    sources: ["ncbe_jurisdictions"],
  },
  {
    slug: "government-relations-lobbyist",
    organizations: [
      {
        name: "Public Affairs Council",
        url: "https://pac.org/",
        focus:
          "Government relations and public affairs professionals at companies and associations.",
        readOn: "2026-12-12",
        pageTitle: "Public Affairs Council | Public Affairs Professionals Worldwide",
      },
    ],
    title: "Government relations specialist or lobbyist",
    family: "public",
    pathway: "jd_or_other",
    aliases: [
      "Lobbyist",
      "Government affairs manager",
      "Public affairs specialist",
      "Advocacy director",
    ],
    short:
      "Represents an organization's interests to lawmakers and agencies on legislation and policy.",
    overview:
      "Government relations professionals explain an organization's position to legislators, staff and agencies, track legislation and help shape proposals. Some are lawyers; many are not. Lobbying at the federal level carries registration and reporting duties under the Lobbying Disclosure Act.",
    responsibilities: [
      "Meeting with legislators, staff and agency officials",
      "Tracking bills and regulations that affect the organization",
      "Building coalitions with allied groups",
      "Preparing position papers and testimony",
    ],
    exampleDay:
      "A government affairs manager meets committee staff about a pending bill, updates the organization's leadership on a markup schedule and works with a coalition on a joint letter.",
    employers: [
      "Companies and trade associations",
      "Nonprofits and advocacy groups",
      "Government relations and lobbying firms",
    ],
    industries: ["Government", "Nonprofit", "Health care", "Energy"],
    educationMinimum: "bachelor",
    requiresJd: "not_required",
    requiresLicense: "not_required",
    certification:
      "Federal registration under the Lobbying Disclosure Act is filed by the lobbying firm, or by the organization that employs in-house lobbyists, with the Secretary of the Senate and the Clerk of the House, and names its lobbyists. The official guidance defines a lobbyist as someone paid by a client whose services include more than one lobbying contact and whose lobbying is 20 percent or more of their time for that client over a three-month period. This describes federal lobbying only.",
    educationNotes: EMPLOYER_SET_EDUCATION,
    licensingNotes: NO_LAW_LICENSE,
    majorsNote:
      "No particular major is required. Political science, public policy, communications and economics are common backgrounds. These are examples of useful preparation, not prerequisites.",
    lawCourses: [
      "Legislation and Regulation",
      "Election and Campaign Finance Law",
      "Administrative Law",
    ],
    clinics: ["Legislative advocacy clinic (for those who attend law school)"],
    internships: [
      "Internship in a legislator's office",
      "Government affairs internship at an association",
    ],
    skills: ["Relationship building", "Persuasive communication", "Political judgment"],
    progression: [
      "Government affairs associate",
      "Manager or registered lobbyist",
      "Director of government relations",
    ],
    settings: ["policy", "in_house", "public_interest"],
    related: ["legislative-staff", "legislative-counsel", "policy-analyst"],
    areas: ["government-public-sector-law", "election-law"],
    sources: ["lda_guidance"],
  },
  attorney({
    slug: "civil-rights-attorney",
    organizations: [
      {
        name: "National Bar Association",
        url: "https://nationalbar.org/",
        focus:
          "Black lawyers and judges; founded in 1925 with a long history in civil rights work.",
        readOn: "2026-12-12",
        pageTitle: "National Bar Association",
      },
      {
        name: "National Police Accountability Project (NPAP)",
        url: "https://nationalpoliceaccountability.org/",
        focus: "Civil rights attorneys who bring cases about police and jail misconduct.",
        readOn: "2026-12-12",
        pageTitle: "National Police Accountability Project (NPAP)",
      },
      {
        name: "National Lawyers Guild",
        url: "https://www.nlg.org/",
        focus: "Lawyers, law students and legal workers focused on civil and human rights.",
        readOn: "2026-12-12",
        pageTitle: "National Lawyers Guild",
      },
      {
        name: "National Employment Lawyers Association (NELA)",
        url: "https://www.nela.org/",
        focus: "Lawyers who represent workers in employment, labor and civil rights disputes.",
        readOn: "2026-12-12",
        pageTitle: "Home - NELA",
      },
    ],
    title: "Civil rights attorney",
    family: "public",
    aliases: ["Civil liberties lawyer", "Impact litigator", "Constitutional rights attorney"],
    short:
      "Litigates and advocates to protect people from discrimination and abuse of government power.",
    overview:
      "Civil rights lawyers bring and defend cases about equal treatment, voting, policing, free expression and other constitutional and statutory rights. Some work on individual cases; others pursue impact litigation and policy change for whole communities.",
    responsibilities: [
      "Investigating complaints and developing cases",
      "Litigating discrimination and constitutional claims",
      "Working with communities and coalitions",
      "Advocating for policy and legislative change",
    ],
    exampleDay:
      "The attorney meets clients about a housing discrimination complaint, works on a brief in a voting case and joins a coalition call about testimony on a proposed policing law.",
    employers: [
      "Civil rights nonprofits",
      "Government civil rights offices",
      "Plaintiff-side law firms",
    ],
    industries: ["Nonprofit", "Government"],
    lawCourses: [
      "Constitutional Law",
      "Civil Rights Litigation",
      "Employment Discrimination",
      "Federal Courts",
      "Remedies",
    ],
    clinics: ["Civil rights clinic", "Impact litigation clinic"],
    internships: [
      "Summer internship at a civil rights organization",
      "Legal internship in a government civil rights office",
    ],
    skills: ["Persuasive writing", "Working with communities", "Persistence over long cases"],
    progression: ["Fellow or staff attorney", "Senior staff attorney", "Legal director"],
    settings: ["public_interest", "government", "small_mid_firm"],
    related: ["disability-rights-attorney", "election-law-attorney", "public-interest-fellow"],
    areas: ["civil-rights-civil-liberties", "constitutional-law", "public-interest-law"],
  }),
  attorney({
    slug: "immigration-attorney",
    organizations: [
      {
        name: "American Immigration Lawyers Association (AILA)",
        url: "https://www.aila.org/",
        focus: "Attorneys and law professors who practise and teach immigration law.",
        readOn: "2026-12-12",
        pageTitle: "Home",
      },
      {
        name: "Federal Bar Association (FBA)",
        url: "https://www.fedbar.org/",
        focus:
          "Lawyers and judges who practise in or before the federal courts and federal agencies.",
        readOn: "2026-12-12",
        pageTitle: "Federal Bar Association – Serving the Federal Legal Community",
      },
    ],
    title: "Immigration attorney",
    family: "public",
    aliases: [
      "Immigration lawyer",
      "Asylum attorney",
      "Removal defense attorney",
      "Business immigration lawyer",
    ],
    short: "Helps people and employers with visas, green cards, asylum and deportation defense.",
    overview:
      "Immigration lawyers represent people seeking to enter, stay in or become citizens of the United States, and employers sponsoring workers. Some focus on humanitarian work such as asylum and removal defense; others on employment-based visas.",
    responsibilities: [
      "Preparing visa, residency and naturalization applications",
      "Representing clients in immigration court",
      "Gathering evidence and preparing clients for interviews and hearings",
      "Advising employers on sponsorship",
    ],
    exampleDay:
      "An immigration attorney prepares an asylum client for testimony, files an employment-based petition for a company client and appears for a short master calendar hearing in immigration court.",
    employers: [
      "Nonprofit legal service providers",
      "Immigration law firms",
      "Corporate immigration practices",
      "Government agencies",
    ],
    industries: ["Nonprofit", "Professional services", "Government"],
    lawCourses: [
      "Immigration Law",
      "Refugee and Asylum Law",
      "Administrative Law",
      "Crimmigration",
      "Evidence",
    ],
    clinics: ["Immigration clinic", "Asylum or removal defense clinic"],
    internships: [
      "Summer internship at an immigrant legal services organization",
      "Judicial internship with an immigration court",
    ],
    skills: [
      "Empathy and cultural awareness",
      "Foreign language ability (helpful)",
      "Organized case management",
    ],
    progression: [
      "Associate or staff attorney",
      "Senior attorney",
      "Managing attorney or firm owner",
    ],
    settings: ["public_interest", "small_mid_firm", "solo", "government"],
    related: [
      "accredited-immigration-representative",
      "human-rights-attorney",
      "legal-aid-attorney",
    ],
    areas: ["immigration-law", "administrative-regulatory-law", "human-rights-law"],
    sources: ["eoir_accreditation"],
  }),
  {
    slug: "accredited-immigration-representative",
    organizations: [
      {
        name: "Immigration Advocates Network",
        url: "https://www.immigrationadvocates.org/",
        focus:
          "Nonprofit immigration legal services providers, including staff working toward DOJ accreditation.",
        readOn: "2026-12-12",
        pageTitle: "Immigration Advocates Network",
      },
    ],
    title: "Accredited immigration representative",
    family: "public",
    pathway: "non_jd",
    aliases: [
      "DOJ accredited representative",
      "Accredited representative",
      "Immigration legal advocate",
    ],
    short:
      "A non-attorney accredited by the Justice Department to represent people in immigration matters.",
    overview:
      "Federal regulations allow non-attorney Accredited Representatives to represent people before the Department of Homeland Security and the Executive Office for Immigration Review. They work only through organizations the Department of Justice has recognized, usually nonprofits serving immigrant communities.",
    responsibilities: [
      "Preparing and filing immigration applications",
      "Screening clients for possible forms of relief",
      "Representing clients before immigration authorities, within the scope of accreditation",
      "Running community information sessions",
    ],
    exampleDay:
      "An accredited representative meets several clients at a community organization to review eligibility for relief, completes a naturalization application and prepares a filing for a family-based petition.",
    employers: [
      "DOJ-recognized nonprofit organizations",
      "Community and faith-based immigrant service organizations",
    ],
    industries: ["Nonprofit"],
    educationMinimum: "high_school",
    requiresJd: "not_required",
    requiresLicense: "not_required",
    certification:
      "Accreditation by the Department of Justice through its Recognition and Accreditation Program (8 C.F.R. § 1292.1(a)(4)). Accredited Representatives may provide immigration legal services only through a Recognized Organization.",
    educationNotes:
      "The program page does not state a degree level. Accreditation and training requirements are set by Department of Justice rules; check the EOIR Recognition and Accreditation page for current requirements.",
    licensingNotes:
      "No law license is required. Accreditation covers immigration matters before DHS and EOIR through a recognized organization only; it does not permit practising law in other matters.",
    majorsNote:
      "No particular major is required. Language skills and experience with immigrant communities are helpful. These are examples of useful preparation, not prerequisites.",
    lawCourses: [],
    clinics: [],
    internships: [
      "Volunteer or staff role at an immigrant legal services nonprofit",
      "Community outreach position at a recognized organization",
    ],
    skills: ["Careful form preparation", "Cultural competence", "Language skills (helpful)"],
    progression: [
      "Program assistant or legal assistant at a recognized organization",
      "Accredited representative",
      "Senior representative or program manager",
    ],
    settings: ["public_interest"],
    related: ["immigration-attorney", "legal-aid-attorney", "paralegal"],
    areas: ["immigration-law", "legal-aid-poverty-law"],
    sources: ["eoir_accreditation"],
  },
  attorney({
    slug: "human-rights-attorney",
    organizations: [
      {
        name: "American Society of International Law (ASIL)",
        url: "https://asil.org/",
        focus: "Lawyers, scholars and students who work on international law.",
        readOn: "2026-12-12",
        pageTitle: "ASIL",
      },
      {
        name: "International Bar Association (IBA)",
        url: "https://www.ibanet.org/",
        focus:
          "Lawyers, bar associations and law societies worldwide, with committees by practice area.",
        readOn: "2026-12-12",
        pageTitle: "International Bar Association | IBA",
      },
    ],
    title: "International and human rights attorney",
    family: "public",
    aliases: [
      "Human rights lawyer",
      "International human rights advocate",
      "International law attorney",
    ],
    short: "Uses domestic and international law to document abuses and protect human rights.",
    overview:
      "Human rights lawyers investigate abuses, bring cases before national courts and international bodies, and advocate for accountability and reform. The work spans nonprofits, international organizations, governments and academic centers, often across borders.",
    responsibilities: [
      "Documenting human rights violations",
      "Preparing submissions to international and regional bodies",
      "Litigating cases in domestic courts with international dimensions",
      "Advising governments and organizations on treaty obligations",
    ],
    exampleDay:
      "A human rights attorney reviews witness statements gathered by field researchers, drafts a submission to an international body and joins a call with partner lawyers abroad about a pending case.",
    employers: [
      "International nonprofits",
      "International organizations",
      "Government foreign affairs offices",
      "University human rights centers",
    ],
    industries: ["Nonprofit", "Government", "International organizations"],
    lawCourses: [
      "International Human Rights Law",
      "Public International Law",
      "International Criminal Law",
      "Refugee Law",
      "Comparative Constitutional Law",
    ],
    clinics: ["International human rights clinic"],
    internships: [
      "Internship with an international organization",
      "Summer fellowship at a human rights nonprofit",
    ],
    skills: [
      "Fact investigation",
      "Cross-cultural communication",
      "Foreign language ability (helpful)",
    ],
    progression: [
      "Fellow or junior attorney",
      "Staff or program attorney",
      "Director or senior legal advisor",
    ],
    settings: ["public_interest", "government", "academia", "policy"],
    related: ["immigration-attorney", "civil-rights-attorney", "national-security-attorney"],
    areas: ["human-rights-law", "international-law"],
  }),
  attorney({
    slug: "national-security-attorney",
    organizations: [
      {
        name: "Federal Bar Association (FBA)",
        url: "https://www.fedbar.org/",
        focus:
          "Lawyers and judges who practise in or before the federal courts and federal agencies.",
        readOn: "2026-12-12",
        pageTitle: "Federal Bar Association – Serving the Federal Legal Community",
      },
      {
        name: "American Society of International Law (ASIL)",
        url: "https://asil.org/",
        focus: "Lawyers, scholars and students who work on international law.",
        readOn: "2026-12-12",
        pageTitle: "ASIL",
      },
    ],
    title: "National security attorney",
    family: "public",
    aliases: [
      "National security lawyer",
      "Intelligence community counsel",
      "Sanctions and export controls attorney",
    ],
    short: "Advises on intelligence, defense, sanctions and other national security law.",
    overview:
      "National security lawyers work on the law that governs defense, intelligence, counterterrorism, sanctions and foreign investment review. Many serve in government legal offices; others advise companies on export controls, sanctions and security reviews of transactions.",
    responsibilities: [
      "Advising on the legal limits of security and intelligence activities",
      "Counselling clients on sanctions and export controls",
      "Preparing filings in foreign investment reviews",
      "Handling classified information under strict procedures",
    ],
    exampleDay:
      "A government national security attorney reviews a proposed operation for legal authority, drafts guidance on a new sanctions program and meets agency staff about an upcoming briefing.",
    employers: [
      "Federal security and defense agencies",
      "Law firms with national security practices",
      "Defense and technology companies",
    ],
    industries: ["Government", "Defense", "Technology"],
    lawCourses: [
      "National Security Law",
      "Foreign Relations Law",
      "Public International Law",
      "Administrative Law",
      "Cybersecurity Law",
    ],
    clinics: ["National security or cybersecurity clinic"],
    internships: [
      "Legal internship at a federal security agency",
      "Summer associate position in a national security practice",
    ],
    skills: ["Discretion", "Analytical rigor", "Writing for senior officials"],
    progression: [
      "Attorney-advisor or associate",
      "Senior counsel",
      "Agency general counsel or partner",
    ],
    settings: ["government", "large_firm", "in_house", "policy"],
    related: ["cybersecurity-attorney", "jag-attorney", "trade-attorney"],
    areas: ["national-security-law", "international-law", "cybersecurity-law"],
  }),
  attorney({
    slug: "election-law-attorney",
    title: "Election law attorney",
    family: "public",
    aliases: [
      "Election lawyer",
      "Political law attorney",
      "Voting rights attorney",
      "Campaign finance lawyer",
    ],
    short:
      "Advises campaigns, parties and election officials, and litigates voting and campaign finance cases.",
    overview:
      "Election lawyers work on how elections are run and financed. They advise candidates, parties and committees on campaign finance and ethics rules, counsel election officials, and litigate disputes over voting rights, ballots and districting.",
    responsibilities: [
      "Advising on campaign finance and disclosure rules",
      "Counselling election officials on administration",
      "Litigating voting rights and ballot access cases",
      "Advising organizations on lobbying and political activity rules",
    ],
    exampleDay:
      "An election lawyer reviews a committee's disclosure report before a filing deadline, answers a nonprofit's question about permissible voter outreach and works on a brief in a redistricting case.",
    employers: [
      "Law firms with political law practices",
      "Election administration offices",
      "Voting rights organizations",
      "Party committees",
    ],
    industries: ["Government", "Nonprofit"],
    lawCourses: [
      "Election Law",
      "Constitutional Law",
      "Campaign Finance Law",
      "Legislation and Regulation",
      "Federal Courts",
    ],
    clinics: ["Voting rights or election law clinic"],
    internships: [
      "Internship with a voting rights organization",
      "Legal internship with an election agency",
    ],
    skills: ["Precise reading of rules", "Working fast near deadlines", "Nonpartisan judgment"],
    progression: [
      "Associate or staff attorney",
      "Senior counsel",
      "Partner, general counsel or agency leadership",
    ],
    settings: ["small_mid_firm", "large_firm", "government", "public_interest"],
    related: ["civil-rights-attorney", "government-relations-lobbyist", "legislative-counsel"],
    areas: ["election-law", "constitutional-law", "civil-rights-civil-liberties"],
  }),
  attorney({
    slug: "legal-aid-attorney",
    organizations: [
      {
        name: "National Legal Aid & Defender Association (NLADA)",
        url: "https://www.nlada.org/",
        focus:
          "Civil legal aid programs and public defense providers and the lawyers who work in them.",
        readOn: "2026-12-12",
        pageTitle: "Home | National Legal Aid & Defender Association",
      },
      {
        name: "Management Information Exchange (MIE)",
        url: "https://mielegalaid.org/",
        focus: "Leaders and managers of civil legal aid programs.",
        readOn: "2026-12-12",
        pageTitle: "Management Information Exchange",
      },
    ],
    title: "Legal aid attorney",
    family: "public",
    aliases: ["Legal services attorney", "Staff attorney (legal aid)", "Poverty lawyer"],
    short:
      "Provides free civil legal help to people with low incomes in housing, family and benefits matters.",
    overview:
      "Legal aid attorneys represent people who cannot afford a lawyer in civil matters that affect their safety, housing, income and families. Many legal aid organizations receive federal grants through the Legal Services Corporation. The work combines heavy caseloads with direct client contact.",
    responsibilities: [
      "Advising and representing clients in civil cases",
      "Defending tenants and protecting access to benefits",
      "Staffing hotlines and community clinics",
      "Identifying patterns that call for broader advocacy",
    ],
    exampleDay:
      "A legal aid attorney covers the morning eviction calendar, meets a client about a denied benefits claim and spends the afternoon drafting a protective order petition for a survivor of domestic violence.",
    employers: [
      "Legal aid organizations",
      "Community legal services nonprofits",
      "Law school clinics",
    ],
    industries: ["Nonprofit"],
    lawCourses: [
      "Poverty Law",
      "Housing Law",
      "Family Law",
      "Administrative Law",
      "Public Benefits Law",
    ],
    clinics: ["Housing or eviction defense clinic", "Family or public benefits clinic"],
    internships: [
      "Summer internship at a legal aid office",
      "Externship with a court self-help center",
    ],
    skills: ["Client communication", "Managing a large caseload", "Courtroom advocacy"],
    progression: [
      "Staff attorney",
      "Senior or supervising attorney",
      "Managing attorney or executive director",
    ],
    settings: ["public_interest"],
    related: ["housing-attorney", "public-interest-fellow", "family-law-attorney"],
    areas: ["legal-aid-poverty-law", "public-interest-law", "housing-law"],
    sources: ["lsc_legal_aid"],
  }),
  attorney({
    slug: "public-interest-fellow",
    organizations: [
      {
        name: "Equal Justice Works",
        url: "https://www.equaljusticeworks.org/",
        focus:
          "Law students and lawyers pursuing public service, including its two-year fellowships.",
        readOn: "2026-12-12",
        pageTitle: "Equal Justice Works",
      },
      {
        name: "National Legal Aid & Defender Association (NLADA)",
        url: "https://www.nlada.org/",
        focus:
          "Civil legal aid programs and public defense providers and the lawyers who work in them.",
        readOn: "2026-12-12",
        pageTitle: "Home | National Legal Aid & Defender Association",
      },
    ],
    title: "Public interest fellow",
    family: "public",
    aliases: [
      "Public interest fellowship attorney",
      "Postgraduate legal fellow",
      "Project-based fellow",
    ],
    short:
      "A new lawyer funded for a set term to work on a project at a nonprofit or public interest office.",
    overview:
      "Public interest fellowships fund recent law graduates for a defined term to work at a nonprofit or government office. Some fellowships support a project the fellow designs with a host organization; others place fellows into existing work.",
    responsibilities: [
      "Carrying out a defined legal project with a host organization",
      "Representing clients under supervision",
      "Building community partnerships",
      "Reporting on the project's results to funders",
    ],
    exampleDay:
      "A fellow runs a legal clinic at a community partner in the morning, drafts a demand letter for a client after lunch and meets a supervisor to review progress on the project's goals.",
    employers: [
      "Nonprofit legal organizations",
      "Public interest law centers",
      "Government offices hosting fellows",
    ],
    industries: ["Nonprofit", "Government"],
    lawCourses: [
      "Public Interest Lawyering",
      "Constitutional Law",
      "Administrative Law",
      "Evidence",
      "Professional Responsibility",
    ],
    clinics: ["Any client-serving clinic", "Community lawyering clinic"],
    internships: ["Summer internships at public interest organizations", "Judicial internship"],
    skills: ["Project planning", "Client service", "Grant and report writing"],
    progression: ["Fellow", "Staff attorney", "Senior attorney or program director"],
    settings: ["public_interest", "government"],
    related: ["legal-aid-attorney", "civil-rights-attorney", "public-defender"],
    areas: ["public-interest-law", "legal-aid-poverty-law", "civil-rights-civil-liberties"],
  }),
  attorney({
    slug: "jag-attorney",
    organizations: [
      {
        name: "Judge Advocates Association",
        url: "https://www.jaa.org/",
        focus: "Current and former military lawyers (judge advocates) of all services.",
        readOn: "2026-12-12",
        pageTitle: "Home",
      },
    ],
    title: "Military judge advocate (JAG)",
    family: "public",
    aliases: ["JAG", "Judge advocate", "JAG officer", "Military lawyer"],
    short:
      "A commissioned officer and licensed lawyer who handles legal work for a branch of the armed forces.",
    overview:
      "Judge advocates are military officers who practise law for their branch of service. They prosecute and defend courts-martial, advise commanders on operational and administrative law, and help service members with personal legal matters. Each branch runs its own judge advocate program.",
    responsibilities: [
      "Prosecuting or defending cases under military justice",
      "Advising commanders on operational and administrative law",
      "Helping service members with wills, leases and family matters",
      "Reviewing contracts and investigations",
    ],
    exampleDay:
      "A judge advocate reviews an investigation for a commander in the morning, sees service members for legal assistance appointments in the afternoon and prepares for a court-martial hearing later in the week.",
    employers: [
      "U.S. Army",
      "U.S. Navy and Marine Corps",
      "U.S. Air Force and Space Force",
      "U.S. Coast Guard",
    ],
    industries: ["Government", "Defense"],
    licensingNotes:
      "Practising law requires admission to the bar of a state or other jurisdiction. For the Army, the JAG Corps states that applicants must have a J.D. from an ABA-accredited law school and a license to practise law in any state. Other branches set their own requirements; check each branch's official program.",
    lawCourses: [
      "Military Law",
      "Criminal Procedure",
      "Evidence",
      "National Security Law",
      "Administrative Law",
    ],
    clinics: ["Criminal defense or prosecution clinic", "Veterans legal clinic"],
    internships: [
      "Summer internship with a military legal office",
      "Externship in a prosecutor's or defender's office",
    ],
    skills: ["Leadership", "Courtroom advocacy", "Adaptability"],
    progression: [
      "Judge advocate",
      "Senior or supervising judge advocate",
      "Military judge or staff judge advocate",
    ],
    settings: ["military_jag", "government"],
    related: ["prosecutor", "national-security-attorney", "public-defender"],
    areas: ["military-veterans-law", "criminal-law", "national-security-law"],
    sources: ["army_jag"],
  }),
];
