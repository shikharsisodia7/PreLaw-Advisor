import { EMPLOYER_SET_EDUCATION, NO_LAW_LICENSE, majors } from "../builders";
import type { CareerSeed } from "../types";

/*
 * Legal operations, compliance and legal support roles. Most do not require a J.D. or a law
 * license. Requirement notes repeat only what the cited BLS and O*NET pages say; where no
 * official occupation corresponds to a role, no labor figure is attached.
 */

export const OPERATIONS_CAREERS: CareerSeed[] = [
  {
    slug: "compliance-officer",
    organizations: [
      {
        name: "International Compliance Association (ICA)",
        url: "https://www.int-comp.org/",
        focus: "Compliance professionals in regulation, anti-money laundering and financial crime.",
        readOn: "2026-12-12",
        pageTitle:
          "International Compliance Association (ICA) - Leading professional body for the global regulatory & financial crime compliance community",
      },
      {
        name: "ISACA",
        url: "https://www.isaca.org/",
        focus: "IT audit, governance, risk and security professionals.",
        readOn: "2026-12-12",
        pageTitle: "ISACA | Empowering Careers. Advancing Trust in Technology.",
      },
    ],
    title: "Compliance officer",
    family: "operations",
    pathway: "jd_or_other",
    aliases: ["Compliance manager", "Chief compliance officer", "Ethics and compliance officer"],
    short:
      "Makes sure an organization follows the laws, regulations and internal policies that apply to it.",
    overview:
      "Compliance officers build and run the programs that keep an organization within the rules: policies, training, monitoring and investigations. They work closely with lawyers but their job is to manage risk across the business day to day, not to represent it in legal matters.",
    responsibilities: [
      "Writing and updating compliance policies and procedures",
      "Training employees on rules that apply to their work",
      "Monitoring activity and testing whether controls work",
      "Investigating reported concerns and recommending fixes",
    ],
    exampleDay:
      "A compliance officer reviews the results of a quarterly controls test in the morning, then meets a business team launching a new product to walk through the rules it must follow. After lunch she reads a hotline report, opens an internal review and finishes by updating a training module for new hires.",
    employers: [
      "Banks and financial firms",
      "Hospitals and health systems",
      "Manufacturers and technology companies",
      "Government agencies",
    ],
    industries: ["Finance", "Health care", "Manufacturing"],
    educationMinimum: "bachelor",
    requiresJd: "not_required",
    requiresLicense: "not_required",
    certification:
      "Optional. The Bureau of Labor Statistics notes that earning professional certification may be helpful for some workers.",
    educationNotes:
      "The Bureau of Labor Statistics says a bachelor's degree is typically required for entry-level compliance officer jobs, and some positions require a degree related to a particular area of compliance. Some employers prefer candidates with a legal background or experience with auditing, so some compliance officers hold a J.D., but it is not required.",
    licensingNotes: NO_LAW_LICENSE,
    majorsNote: majors(
      "The Bureau of Labor Statistics names business, social science and engineering among common fields of study.",
    ),
    lawCourses: [
      "Corporate Compliance",
      "Administrative Law",
      "Business Associations",
      "White Collar Crime",
    ],
    clinics: ["Regulatory or administrative law clinic"],
    internships: [
      "Compliance department internship at a bank or company",
      "Internship with a regulatory agency",
    ],
    skills: [
      "Reading and applying regulations",
      "Risk assessment",
      "Clear training and policy writing",
      "Discretion in investigations",
    ],
    progression: [
      "Compliance analyst or specialist",
      "Compliance officer or manager",
      "Chief compliance officer",
    ],
    settings: ["compliance", "in_house", "government"],
    related: ["compliance-analyst", "regulatory-affairs-specialist", "in-house-counsel"],
    areas: ["corporate-compliance", "administrative-regulatory-law"],
    sources: ["bls_compliance", "onet_compliance"],
    soc: "compliance",
  },
  {
    slug: "compliance-analyst",
    organizations: [
      {
        name: "International Compliance Association (ICA)",
        url: "https://www.int-comp.org/",
        focus: "Compliance professionals in regulation, anti-money laundering and financial crime.",
        readOn: "2026-12-12",
        pageTitle:
          "International Compliance Association (ICA) - Leading professional body for the global regulatory & financial crime compliance community",
      },
      {
        name: "Association of Certified Fraud Examiners (ACFE)",
        url: "https://www.acfe.com/",
        focus: "Fraud examiners and investigators, with a professional certification.",
        readOn: "2026-12-12",
        pageTitle: "Association of Certified Fraud Examiners",
      },
    ],
    title: "Compliance analyst",
    family: "operations",
    pathway: "non_jd",
    aliases: ["Compliance specialist", "Compliance associate", "AML analyst"],
    short:
      "Tests controls, reviews transactions and documents how an organization meets its rules.",
    overview:
      "Compliance analysts do much of the hands-on work in a compliance program. They review transactions and records, test whether controls are working, track regulatory changes and prepare the reports compliance officers and managers rely on.",
    responsibilities: [
      "Reviewing transactions, records or alerts for possible issues",
      "Testing controls and documenting the results",
      "Tracking new regulations and summarizing what changes",
      "Preparing reports for compliance officers and regulators",
    ],
    exampleDay:
      "An analyst clears a queue of flagged transactions in the morning, writing up the two that need escalation. In the afternoon he samples files for a controls test and drafts a short summary of a new regulatory notice for his manager.",
    employers: [
      "Banks, payment and insurance companies",
      "Health care organizations",
      "Consulting firms",
      "Government agencies",
    ],
    industries: ["Finance", "Insurance", "Health care"],
    educationMinimum: "bachelor",
    requiresJd: "not_required",
    requiresLicense: "not_required",
    certification:
      "Optional. The Bureau of Labor Statistics notes that professional certification may be helpful for some compliance workers.",
    educationNotes:
      "The Bureau of Labor Statistics says a bachelor's degree is typically required for entry-level compliance jobs, and some positions require a degree related to a particular area of compliance.",
    licensingNotes: NO_LAW_LICENSE,
    majorsNote: majors(
      "Business, accounting, economics and social science backgrounds are useful for analytical compliance work.",
    ),
    lawCourses: [
      "Legal Research and Writing",
      "Administrative Law",
      "Banking Regulation",
      "Corporate Compliance",
    ],
    clinics: [],
    internships: [
      "Compliance or risk internship at a financial institution",
      "Internship with a regulator's examination staff",
    ],
    skills: ["Attention to detail", "Data review", "Concise report writing"],
    progression: [
      "Compliance analyst",
      "Senior analyst or specialist",
      "Compliance officer or manager",
    ],
    settings: ["compliance", "in_house", "government"],
    related: ["compliance-officer", "regulatory-affairs-specialist", "fintech-regulatory-counsel"],
    areas: ["corporate-compliance", "banking-financial-services"],
    sources: ["bls_compliance", "onet_compliance"],
    soc: "compliance",
    laborNote:
      "BLS does not publish a separate figure for analysts; this is the Compliance Officers occupation.",
  },
  {
    slug: "regulatory-affairs-specialist",
    organizations: [
      {
        name: "Regulatory Affairs Professionals Society (RAPS)",
        url: "https://www.raps.org/",
        focus:
          "Regulatory professionals in health products such as drugs, medical devices and biologics.",
        readOn: "2026-12-12",
        pageTitle: "Homepage | RAPS",
      },
    ],
    title: "Regulatory affairs specialist",
    family: "operations",
    pathway: "non_jd",
    aliases: ["Regulatory affairs associate", "Regulatory specialist", "RA specialist"],
    short:
      "Prepares the submissions and records that regulated products need to reach and stay on the market.",
    overview:
      "Regulatory affairs specialists help companies in regulated industries, such as drugs, medical devices and food, meet the requirements of the agencies that oversee them. They assemble submissions, track rule changes and coordinate between scientists, manufacturing teams and regulators.",
    responsibilities: [
      "Preparing and assembling regulatory submissions",
      "Tracking agency guidance and rule changes",
      "Reviewing labels and product materials for regulatory fit",
      "Keeping records of correspondence with regulators",
    ],
    exampleDay:
      "A specialist starts by checking a submission's sections against an internal checklist, then joins a meeting with the quality team about a manufacturing change that may need to be reported. Later she reviews proposed label text and logs a question for the agency.",
    employers: [
      "Pharmaceutical and medical device companies",
      "Food and consumer product companies",
      "Contract research and consulting firms",
    ],
    industries: ["Life sciences", "Health care", "Consumer products"],
    educationMinimum: "bachelor",
    requiresJd: "not_required",
    requiresLicense: "not_required",
    educationNotes: EMPLOYER_SET_EDUCATION,
    licensingNotes: NO_LAW_LICENSE,
    majorsNote: majors(
      "Science backgrounds such as biology or chemistry are common in regulated product work, as are business and public health.",
    ),
    lawCourses: [
      "Food and Drug Law",
      "Administrative Law",
      "Health Law",
      "Legal Research and Writing",
    ],
    clinics: [],
    internships: [
      "Regulatory affairs internship at a life sciences company",
      "Internship with a public health or product safety agency",
    ],
    skills: ["Organization of complex documents", "Scientific literacy", "Precise writing"],
    progression: [
      "Regulatory affairs associate",
      "Regulatory affairs specialist or manager",
      "Director of regulatory affairs",
    ],
    settings: ["compliance", "in_house", "government"],
    related: ["fda-regulatory-attorney", "compliance-officer", "healthcare-attorney"],
    areas: ["bioethics-life-sciences-law", "administrative-regulatory-law", "health-law"],
    sources: ["onet_regulatory", "bls_compliance"],
    soc: "regulatory_affairs",
  },
  {
    slug: "legal-operations-manager",
    organizations: [
      {
        name: "CLOC (Corporate Legal Operations Consortium)",
        url: "https://cloc.org/",
        focus:
          "Legal operations professionals who run the business side of legal departments and firms.",
        readOn: "2026-12-12",
        pageTitle: "The Leading Peer-Driven Community for Legal Operations",
      },
      {
        name: "Association of Legal Administrators (ALA)",
        url: "https://www.alanet.org/",
        focus:
          "Administrators and managers who run the business operations of law firms and legal departments.",
        readOn: "2026-12-12",
        pageTitle: "ALA | Association of Legal Administrators",
      },
    ],
    title: "Legal operations manager",
    family: "operations",
    pathway: "non_jd",
    aliases: ["Legal ops manager", "Legal operations specialist", "Director of legal operations"],
    short:
      "Runs the business side of a legal department: budgets, vendors, technology and workflow.",
    overview:
      "Legal operations managers help an in-house legal team work efficiently. They manage outside counsel spending, choose and run legal software, measure workloads and design processes, so lawyers can focus on legal judgment. No official government occupation corresponds to this role, so no wage figure is shown.",
    responsibilities: [
      "Managing the legal department's budget and outside counsel invoices",
      "Selecting and administering matter management and contract tools",
      "Designing intake and approval workflows",
      "Reporting on workload, spending and turnaround times",
    ],
    exampleDay:
      "A legal operations manager reviews last month's outside counsel invoices against budgets, meets a software vendor about a contract tool rollout and builds a dashboard for the general counsel showing how quickly contract requests are being handled.",
    employers: [
      "Corporate legal departments",
      "Law firms",
      "Legal technology and consulting companies",
    ],
    industries: ["Technology", "Finance", "Professional services"],
    educationMinimum: "bachelor",
    requiresJd: "not_required",
    requiresLicense: "not_required",
    educationNotes: EMPLOYER_SET_EDUCATION,
    licensingNotes: NO_LAW_LICENSE,
    majorsNote: majors(
      "Business, information systems, finance and project management backgrounds suit this work.",
    ),
    lawCourses: [
      "Law Practice Management",
      "Legal Technology",
      "Contracts",
      "Professional Responsibility",
    ],
    clinics: [],
    internships: [
      "Legal operations internship in a corporate legal department",
      "Internship at a legal technology company",
    ],
    skills: [
      "Project management",
      "Budgeting and data analysis",
      "Process design",
      "Vendor management",
    ],
    progression: [
      "Legal operations analyst or specialist",
      "Legal operations manager",
      "Director or head of legal operations",
    ],
    settings: ["in_house", "compliance", "large_firm"],
    related: ["in-house-counsel", "legal-technologist", "contract-manager"],
    areas: ["corporate-compliance", "technology-law"],
    sources: ["ncbe_jurisdictions"],
  },
  {
    slug: "contract-manager",
    organizations: [
      {
        name: "World Commerce & Contracting (WorldCC)",
        url: "https://www.worldcc.com/",
        focus: "Commercial and contract management professionals in companies worldwide.",
        readOn: "2026-12-12",
        pageTitle: "Commercial & Contract Management Authority | WorldCC | WorldCC",
      },
      {
        name: "National Contract Management Association (NCMA)",
        url: "https://www.ncmahq.org/",
        focus:
          "Contract management and procurement professionals, especially in government contracting.",
        readOn: "2026-12-12",
        pageTitle: "Home",
      },
    ],
    title: "Contract manager",
    family: "operations",
    pathway: "non_jd",
    aliases: ["Contracts administrator", "Contract specialist", "Contract negotiator"],
    short:
      "Prepares, tracks and negotiates an organization's routine contracts within set guidelines.",
    overview:
      "Contract managers handle the flow of agreements an organization signs with customers, suppliers and partners. They draft from templates, negotiate standard terms, track obligations and renewals, and send unusual issues to lawyers. No official government occupation corresponds to this role, so no wage figure is shown.",
    responsibilities: [
      "Preparing contracts from approved templates",
      "Negotiating standard commercial terms within guidelines",
      "Tracking deadlines, renewals and obligations",
      "Escalating non-standard terms to legal counsel",
    ],
    exampleDay:
      "A contract manager starts with three supplier agreements returned with edits, accepts the routine changes and flags a liability clause for in-house counsel. In the afternoon he updates the renewal tracker and walks a sales team through the order form.",
    employers: ["Companies of every size", "Government contractors", "Hospitals and universities"],
    industries: ["Technology", "Manufacturing", "Government contracting"],
    educationMinimum: "bachelor",
    requiresJd: "not_required",
    requiresLicense: "not_required",
    educationNotes: EMPLOYER_SET_EDUCATION,
    licensingNotes: NO_LAW_LICENSE,
    majorsNote: majors("Business, supply chain and communication backgrounds are useful."),
    lawCourses: ["Contracts", "Contract Drafting", "Government Contracts", "Negotiation"],
    clinics: [],
    internships: [
      "Contracts or procurement internship at a company",
      "Internship in a government contracting office",
    ],
    skills: ["Careful reading", "Negotiation", "Organization", "Knowing when to escalate"],
    progression: [
      "Contract specialist or administrator",
      "Contract manager",
      "Director of contracts",
    ],
    settings: ["in_house", "government", "compliance"],
    related: ["in-house-counsel", "legal-operations-manager", "paralegal"],
    areas: ["commercial-law", "government-contracts-law"],
    sources: ["ncbe_jurisdictions"],
  },
  {
    slug: "legal-technologist",
    organizations: [
      {
        name: "International Legal Technology Association (ILTA)",
        url: "https://www.iltanet.org/home",
        focus: "Technology professionals who work in law firms and legal departments.",
        readOn: "2026-12-12",
        pageTitle: "Home - ILTA",
      },
      {
        name: "CLOC (Corporate Legal Operations Consortium)",
        url: "https://cloc.org/",
        focus:
          "Legal operations professionals who run the business side of legal departments and firms.",
        readOn: "2026-12-12",
        pageTitle: "The Leading Peer-Driven Community for Legal Operations",
      },
    ],
    title: "Legal technologist or legal engineer",
    family: "operations",
    pathway: "non_jd",
    aliases: [
      "Legal engineer",
      "Legal technology specialist",
      "Legal solutions architect",
      "Legal innovation manager",
    ],
    short: "Builds and configures software and automated workflows for lawyers and legal teams.",
    overview:
      "Legal technologists sit between lawyers and software. They map how legal work gets done, then build or configure tools such as document automation, contract review systems and intake workflows. Some have legal training and some come from software or data roles. No official government occupation corresponds to this role, so no wage figure is shown.",
    responsibilities: [
      "Mapping legal processes and finding steps to automate",
      "Configuring document automation and contract tools",
      "Testing tools with lawyers and refining them",
      "Training legal teams to use new systems",
    ],
    exampleDay:
      "A legal engineer interviews two lawyers about how they prepare a standard agreement, builds a draft template with conditional clauses and tests it against past deals. Later she fixes a problem in an intake form and runs a short demo for the team.",
    employers: [
      "Law firms",
      "Corporate legal departments",
      "Legal technology companies",
      "Courts and legal aid organizations",
    ],
    industries: ["Technology", "Professional services"],
    educationMinimum: "bachelor",
    requiresJd: "not_required",
    requiresLicense: "not_required",
    educationNotes: EMPLOYER_SET_EDUCATION,
    licensingNotes: NO_LAW_LICENSE,
    majorsNote: majors(
      "Computer science, information science and data backgrounds are useful, as is legal training.",
    ),
    lawCourses: [
      "Legal Technology",
      "Law and Artificial Intelligence",
      "Contract Drafting",
      "Professional Responsibility",
    ],
    clinics: ["Legal technology or innovation lab"],
    internships: [
      "Internship at a legal technology company",
      "Innovation team internship at a law firm",
    ],
    skills: ["Process mapping", "Software configuration", "Explaining technology to lawyers"],
    progression: [
      "Legal technology analyst",
      "Legal engineer or technologist",
      "Head of legal innovation or product",
    ],
    settings: ["large_firm", "in_house", "public_interest"],
    related: ["legal-operations-manager", "technology-ai-counsel", "law-librarian"],
    areas: ["technology-law", "artificial-intelligence-law"],
    sources: ["ncbe_jurisdictions"],
  },
  {
    slug: "paralegal",
    organizations: [
      {
        name: "NALA, The Paralegal Association",
        url: "https://nala.org/",
        focus: "Paralegals and legal assistants; also offers voluntary professional certification.",
        readOn: "2026-12-12",
        pageTitle: "NALA – The leading paralegal association",
      },
    ],
    title: "Paralegal",
    family: "operations",
    pathway: "non_jd",
    aliases: ["Legal assistant (paralegal)", "Litigation paralegal", "Corporate paralegal"],
    short: "Supports lawyers with research, document drafting, case files and filings.",
    overview:
      "Paralegals do substantive legal support work under lawyers' supervision: researching, drafting documents, organizing evidence and keeping cases and transactions on schedule. They work in every practice area and setting, from litigation teams to corporate departments.",
    responsibilities: [
      "Researching facts, laws and prior filings",
      "Drafting documents for a lawyer's review",
      "Organizing exhibits, discovery and case files",
      "Tracking deadlines and preparing filings",
    ],
    exampleDay:
      "A litigation paralegal prepares an exhibit list for a hearing, indexes documents produced by the other side and drafts a routine discovery notice for the supervising attorney to review. In the afternoon she checks the court calendar and updates the team's deadline chart.",
    employers: [
      "Law firms",
      "Corporate legal departments",
      "Government agencies",
      "Legal aid organizations",
    ],
    industries: ["Professional services", "Government", "Finance"],
    educationMinimum: "associate",
    requiresJd: "not_required",
    requiresLicense: "not_required",
    certification:
      "Optional. The Bureau of Labor Statistics says that, although not required, some employers prefer or require completion of a paralegal certification program, and certification typically requires passing an examination.",
    educationNotes:
      "The Bureau of Labor Statistics describes a common path as an associate's degree in paralegal studies. Some employers prefer or require a bachelor's degree, and some candidates add a paralegal certificate to a degree in another field.",
    licensingNotes:
      "The Bureau of Labor Statistics does not describe a paralegal license. Paralegals work for and under the supervision of lawyers and do not practise law on their own.",
    majorsNote: majors("Paralegal studies, English, political science and business are useful."),
    lawCourses: ["Legal Research and Writing", "Civil Procedure", "Contracts", "Legal Ethics"],
    clinics: [],
    internships: [
      "Paralegal internship at a law firm",
      "Internship in a government legal office or legal aid organization",
    ],
    skills: ["Organization", "Research", "Clear writing", "Meeting deadlines"],
    progression: ["Paralegal", "Senior paralegal", "Paralegal manager or litigation support lead"],
    settings: ["large_firm", "small_mid_firm", "in_house", "government"],
    related: ["legal-assistant", "trial-attorney", "law-librarian"],
    areas: ["litigation", "business-corporate-law"],
    sources: ["bls_paralegals", "onet_paralegals"],
    soc: "paralegals",
  },
  {
    slug: "legal-assistant",
    organizations: [
      {
        name: "NALA, The Paralegal Association",
        url: "https://nala.org/",
        focus: "Paralegals and legal assistants; also offers voluntary professional certification.",
        readOn: "2026-12-12",
        pageTitle: "NALA – The leading paralegal association",
      },
    ],
    title: "Legal assistant",
    family: "operations",
    pathway: "non_jd",
    aliases: ["Legal secretary", "Legal administrative assistant"],
    short:
      "Keeps a legal team running: scheduling, correspondence, document preparation and filing.",
    overview:
      "Legal assistants handle the administrative and document work that keeps lawyers' practices moving: calendars, correspondence, formatting and filing. In some offices the title overlaps with paralegal work. The Bureau of Labor Statistics reports paralegals and legal assistants as one occupation.",
    responsibilities: [
      "Managing attorneys' calendars and client communication",
      "Formatting and proofreading legal documents",
      "Filing documents with courts and agencies",
      "Maintaining client and case records",
    ],
    exampleDay:
      "A legal assistant schedules depositions for two cases, proofreads and formats a brief before filing it electronically and answers client calls, routing legal questions to the attorney.",
    employers: ["Law firms", "Corporate legal departments", "Government legal offices"],
    industries: ["Professional services", "Government"],
    educationMinimum: "associate",
    requiresJd: "not_required",
    requiresLicense: "not_required",
    educationNotes:
      "The Bureau of Labor Statistics lists an associate's degree as typical entry-level education for paralegals and legal assistants, which it reports together. Employers set their own requirements.",
    licensingNotes:
      "The Bureau of Labor Statistics does not describe a license for this occupation. Legal assistants work under lawyers' supervision and do not give legal advice.",
    majorsNote: majors("Paralegal studies, office administration and English are useful."),
    lawCourses: ["Legal Research and Writing", "Civil Procedure", "Legal Ethics"],
    clinics: [],
    internships: [
      "Administrative internship at a law firm",
      "Internship in a court or government legal office",
    ],
    skills: ["Organization", "Proofreading", "Professional communication"],
    progression: [
      "Legal assistant",
      "Senior legal assistant or paralegal",
      "Office or practice manager",
    ],
    settings: ["small_mid_firm", "large_firm", "in_house", "government"],
    related: ["paralegal", "court-clerk", "legal-operations-manager"],
    areas: ["litigation"],
    sources: ["bls_paralegals", "onet_paralegals"],
    soc: "paralegals",
  },
  {
    slug: "title-examiner",
    organizations: [
      {
        name: "American Land Title Association (ALTA)",
        url: "https://www.alta.org/",
        focus:
          "The title insurance and abstract industry, including title searchers, examiners and agents.",
        readOn: "2026-12-12",
        pageTitle: "ALTA - American Land Title Association",
      },
    ],
    title: "Title examiner",
    family: "operations",
    pathway: "non_jd",
    aliases: ["Title searcher", "Title abstractor", "Title officer"],
    short:
      "Searches public records to confirm who owns a property and what claims are attached to it.",
    overview:
      "Title examiners research land records, court filings and tax records to establish the ownership history of real estate and any liens, easements or judgments against it. Their findings support real estate sales, loans and title insurance.",
    responsibilities: [
      "Searching deeds, mortgages and court records",
      "Summarizing ownership history and recorded claims",
      "Identifying defects that must be cleared before closing",
      "Preparing reports for title insurers, lenders and lawyers",
    ],
    exampleDay:
      "A title examiner pulls the recorded history of a house under contract, notes an old mortgage that was never released and a utility easement, and writes up the requirements the seller must meet before closing.",
    employers: [
      "Title insurance companies",
      "Real estate law firms",
      "Abstract companies",
      "Lenders",
    ],
    industries: ["Real estate", "Insurance", "Finance"],
    educationMinimum: "high_school",
    requiresJd: "not_required",
    requiresLicense: "not_required",
    educationNotes:
      "No law sets a degree level for this role; employers decide what education and training they require.",
    licensingNotes: NO_LAW_LICENSE,
    majorsNote: majors("Business, real estate and paralegal studies are useful."),
    lawCourses: ["Property", "Real Estate Transactions", "Legal Research and Writing"],
    clinics: [],
    internships: ["Internship at a title company", "Internship with a real estate law practice"],
    skills: ["Records research", "Attention to detail", "Concise written summaries"],
    progression: ["Title searcher", "Title examiner", "Senior examiner or title officer"],
    settings: ["small_mid_firm", "in_house"],
    related: ["real-estate-attorney", "paralegal", "court-clerk"],
    areas: ["real-estate-law"],
    sources: ["onet_title_examiners"],
    soc: "title_examiners",
  },
  {
    slug: "court-reporter",
    organizations: [
      {
        name: "National Court Reporters Association (NCRA)",
        url: "https://www.ncra.org/",
        focus:
          "Stenographic court reporters and captioners, with voluntary certification programs.",
        readOn: "2026-12-12",
        pageTitle: "Home | National Court Reporters Association | NCRA",
      },
      {
        name: "National Verbatim Reporters Association (NVRA)",
        url: "https://nvra.org/",
        focus: "Voice-writing court reporters, with certification programs.",
        readOn: "2026-12-12",
        pageTitle: "The National Verbatim Reporters Association | The Voice of the Future",
      },
      {
        name: "CAPTUR (formerly the American Association of Electronic Reporters and Transcribers)",
        url: "https://captur.org/",
        focus: "Digital court reporters and transcribers, with certification programs.",
        readOn: "2026-12-12",
        pageTitle: "Home | Captur",
      },
    ],
    title: "Court reporter",
    family: "operations",
    pathway: "non_jd",
    aliases: ["Stenographer", "Deposition reporter", "Official court reporter"],
    short:
      "Creates word-for-word transcripts of court proceedings, depositions and other legal events.",
    overview:
      "Court reporters capture everything said in trials, hearings and depositions and produce the official transcript lawyers and judges rely on. Many also caption live events. They work in courtrooms, for reporting firms or as freelancers.",
    responsibilities: [
      "Recording proceedings verbatim with specialized equipment",
      "Producing and certifying transcripts",
      "Reading back testimony when asked",
      "Maintaining exhibit records and transcript files",
    ],
    exampleDay:
      "A freelance reporter covers a morning deposition in a contract dispute, then spends the afternoon editing the rough transcript and preparing a certified copy for the lawyers who ordered it.",
    employers: ["State and local courts", "Court reporting firms", "Captioning companies"],
    industries: ["Government", "Professional services", "Media"],
    educationMinimum: "certificate",
    requiresJd: "not_required",
    requiresLicense: "not_required",
    certification:
      "The Bureau of Labor Statistics says many states require court reporters and simultaneous captioners to be licensed or certified by a professional association. Rules vary by state and by type of reporting.",
    educationNotes:
      "The Bureau of Labor Statistics notes that many community colleges and technical institutes offer postsecondary certificate programs, which typically take 2 or 3 years to complete.",
    licensingNotes:
      "No law license is involved. Any state license or certification for court reporting is a separate credential, described above.",
    majorsNote: majors(
      "Court reporting programs are the usual preparation; strong English skills help.",
    ),
    lawCourses: ["Legal Terminology", "Court Procedures", "Evidence (introductory)"],
    clinics: [],
    internships: [
      "Supervised internship with an official court reporter",
      "Internship at a court reporting firm",
    ],
    skills: ["Speed and accuracy", "Concentration", "Grammar and punctuation"],
    progression: [
      "Student or freelance reporter",
      "Official court reporter",
      "Firm owner or captioning specialist",
    ],
    settings: ["judiciary_clerkship", "solo", "government"],
    related: ["court-clerk", "paralegal", "court-administrator"],
    areas: ["litigation"],
    sources: ["bls_court_reporters", "onet_court_reporters"],
    soc: "court_reporters",
  },
  {
    slug: "law-librarian",
    organizations: [
      {
        name: "American Association of Law Libraries (AALL)",
        url: "https://www.aallnet.org/",
        focus:
          "Law librarians and legal information professionals in courts, firms, schools and government.",
        readOn: "2026-12-12",
        pageTitle: "Homepage - AALL",
      },
    ],
    title: "Law librarian or legal researcher",
    family: "operations",
    pathway: "jd_or_other",
    aliases: ["Law librarian", "Legal researcher", "Research librarian", "Knowledge manager"],
    short: "Finds and organizes legal information and teaches others how to research it.",
    overview:
      "Law librarians manage legal research collections and databases in law schools, courts, firms and government. They answer difficult research questions, teach research methods and help organizations manage their own knowledge.",
    responsibilities: [
      "Answering research requests from lawyers, judges or students",
      "Selecting and managing research databases and collections",
      "Teaching legal research classes and trainings",
      "Organizing internal knowledge and precedents",
    ],
    exampleDay:
      "A firm law librarian tracks down the legislative history of a statute for a litigation team, renews a database contract and runs a lunchtime training for new associates on researching state regulations.",
    employers: [
      "Law school libraries",
      "Court and government law libraries",
      "Law firms",
      "Corporate legal departments",
    ],
    industries: ["Education", "Government", "Professional services"],
    educationMinimum: "graduate",
    requiresJd: "common",
    requiresLicense: "not_required",
    otherDegree:
      "The Bureau of Labor Statistics says librarians typically need a master's degree in library science (MLS).",
    educationNotes:
      "The Bureau of Labor Statistics says librarians typically need a master's degree in library science, and that a law librarian may be required to have a law degree. Some positions therefore ask for both.",
    licensingNotes:
      "No law license is required to work as a librarian. A role that also involves practising law would need bar admission.",
    majorsNote: majors("History, English, political science and information science are useful."),
    lawCourses: ["Advanced Legal Research", "Legal Research and Writing", "Legislation"],
    clinics: [],
    internships: [
      "Internship in a law school or court library",
      "Research or knowledge management internship at a firm",
    ],
    skills: ["Research strategy", "Teaching", "Information organization"],
    progression: [
      "Reference or research librarian",
      "Head of research services",
      "Library director",
    ],
    settings: ["academia", "judiciary_clerkship", "large_firm", "government"],
    related: ["academic-legal-researcher", "paralegal", "legal-technologist"],
    areas: ["technology-law"],
    sources: ["bls_librarians", "onet_librarians"],
    soc: "librarians",
  },
  {
    slug: "dispute-resolution-case-manager",
    title: "Dispute resolution case manager",
    family: "operations",
    pathway: "non_jd",
    aliases: [
      "ADR case manager",
      "Mediation program coordinator",
      "Arbitration case administrator",
    ],
    short:
      "Administers mediation and arbitration cases: scheduling, filings, neutral selection and records.",
    overview:
      "Dispute resolution case managers keep mediation and arbitration cases moving at dispute resolution providers and court programs. They handle filings, help parties select a neutral, schedule sessions and manage case records. The Bureau of Labor Statistics covers arbitrators and mediators, not case managers, so no official figure corresponds to this role.",
    responsibilities: [
      "Opening cases and checking filings for completeness",
      "Helping parties select a mediator or arbitrator",
      "Scheduling sessions and managing deadlines",
      "Keeping case records and answering procedural questions",
    ],
    exampleDay:
      "A case manager opens two new arbitration filings, sends party lists of available arbitrators, schedules a mediation session and answers a lawyer's question about the provider's fee rules.",
    employers: [
      "Arbitration and mediation providers",
      "Court-connected mediation programs",
      "Community mediation centers",
    ],
    industries: ["Professional services", "Government", "Nonprofit"],
    educationMinimum: "bachelor",
    requiresJd: "not_required",
    requiresLicense: "not_required",
    educationNotes: EMPLOYER_SET_EDUCATION,
    licensingNotes: NO_LAW_LICENSE,
    majorsNote: majors("Communication, psychology, business and political science are useful."),
    lawCourses: ["Alternative Dispute Resolution", "Negotiation", "Mediation", "Arbitration"],
    clinics: ["Mediation clinic"],
    internships: [
      "Internship at a dispute resolution provider",
      "Internship with a court mediation program",
    ],
    skills: ["Case management", "Neutral, clear communication", "Organization"],
    progression: ["Case administrator", "Case manager", "Program director"],
    settings: ["public_interest", "judiciary_clerkship", "in_house"],
    related: ["mediator", "arbitrator", "court-administrator"],
    areas: ["alternative-dispute-resolution"],
    sources: ["bls_arbitrators"],
  },
];
