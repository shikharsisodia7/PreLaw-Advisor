import { attorney } from "../builders";
import type { CareerSeed } from "../types";

/** Roles serving individuals, families and communities. All are law practice. */
export const PERSONAL_CAREERS: CareerSeed[] = [
  attorney({
    slug: "family-law-attorney",
    organizations: [
      {
        name: "Association of Family and Conciliation Courts (AFCC)",
        url: "https://www.afccnet.org/",
        focus:
          "Family lawyers, judges, mediators and mental health professionals who work on family disputes.",
        readOn: "2026-12-12",
        pageTitle: "Association of Family and Conciliation Courts",
      },
    ],
    title: "Family law attorney",
    family: "personal",
    aliases: ["Divorce lawyer", "Family lawyer", "Domestic relations attorney", "Custody attorney"],
    short: "Helps people through divorce, custody, support, adoption and protection from abuse.",
    overview:
      "Family lawyers represent people at some of the most difficult moments in their lives. They handle divorce and property division, custody and parenting plans, child and spousal support, adoption and protective orders, working in negotiation, mediation and court.",
    responsibilities: [
      "Advising clients on divorce, custody and support options",
      "Gathering financial information and preparing disclosures",
      "Negotiating settlements and parenting plans",
      "Representing clients at hearings and trials",
    ],
    exampleDay:
      "A family lawyer begins with a temporary custody hearing, meets a new client about a separation in the late morning and spends the afternoon reviewing financial statements to prepare a settlement proposal.",
    employers: [
      "Solo and small family law practices",
      "Legal aid organizations",
      "Mid-size general practice firms",
    ],
    industries: ["Professional services", "Public interest"],
    lawCourses: [
      "Family Law",
      "Children and the Law",
      "Domestic Violence and the Law",
      "Negotiation",
      "Trial Advocacy",
    ],
    clinics: ["Family law clinic", "Domestic violence clinic"],
    internships: ["Clerkship at a family law firm", "Internship at a legal aid family unit"],
    skills: [
      "Empathy and client counseling",
      "Negotiation",
      "Financial analysis",
      "Courtroom advocacy",
    ],
    progression: [
      "Associate at a family law practice or legal aid office",
      "Experienced practitioner or partner",
      "Firm owner, mediator or family court judge",
    ],
    settings: ["solo", "small_mid_firm", "public_interest"],
    related: ["mediator", "legal-aid-attorney", "estate-planning-attorney"],
    areas: ["family-law", "domestic-violence-law", "juvenile-law"],
    sources: ["lsc_legal_aid"],
  }),
  attorney({
    slug: "estate-planning-attorney",
    organizations: [
      {
        name: "American College of Trust and Estate Counsel (ACTEC)",
        url: "https://www.actec.org/",
        focus:
          "Experienced lawyers in wills, trusts, estate planning and related tax law; membership is by election.",
        readOn: "2026-12-12",
        pageTitle: "ACTEC | The American College of Trust and Estate Counsel",
      },
      {
        name: "National Academy of Elder Law Attorneys (NAELA)",
        url: "https://www.naela.org/",
        focus:
          "Attorneys who serve older adults and people with disabilities, including long-term care and planning.",
        readOn: "2026-12-12",
        pageTitle: "National Academy of Elder Law Attorneys Home NAELA",
      },
    ],
    title: "Estate planning attorney",
    family: "personal",
    aliases: ["Trusts and estates lawyer", "Wills attorney", "Probate attorney", "Estate lawyer"],
    short:
      "Prepares wills and trusts and guides families through probate and the transfer of property.",
    overview:
      "Estate planning lawyers help people decide what happens to their property and their care if they die or become unable to make decisions. They draft wills, trusts and powers of attorney, and help families settle estates through probate.",
    responsibilities: [
      "Interviewing clients about family, assets and goals",
      "Drafting wills, trusts and health care directives",
      "Advising on gift and estate tax consequences",
      "Administering estates and trusts after a death",
    ],
    exampleDay:
      "An estate planning attorney meets a couple to review a draft trust, signs documents with an elderly client and witnesses in the afternoon, and prepares a court filing to open a probate estate.",
    employers: [
      "Small and mid-size firms",
      "Trusts and estates groups in large firms",
      "Bank trust departments",
    ],
    industries: ["Professional services", "Finance"],
    lawCourses: [
      "Wills, Trusts and Estates",
      "Estate and Gift Tax",
      "Property",
      "Elder Law",
      "Federal Income Tax",
    ],
    clinics: ["Estate planning or wills clinic", "Elder law clinic"],
    internships: [
      "Clerkship at a trusts and estates firm",
      "Internship in a bank trust department",
    ],
    skills: [
      "Careful drafting",
      "Explaining complex options simply",
      "Discretion",
      "Tax awareness",
    ],
    progression: [
      "Associate",
      "Senior associate or counsel",
      "Partner, practice owner or trust officer",
    ],
    settings: ["small_mid_firm", "solo", "large_firm"],
    related: ["elder-law-attorney", "tax-attorney", "family-law-attorney"],
    areas: ["trusts-estates", "tax-law", "elder-law"],
  }),
  attorney({
    slug: "elder-law-attorney",
    organizations: [
      {
        name: "National Academy of Elder Law Attorneys (NAELA)",
        url: "https://www.naela.org/",
        focus:
          "Attorneys who serve older adults and people with disabilities, including long-term care and planning.",
        readOn: "2026-12-12",
        pageTitle: "National Academy of Elder Law Attorneys Home NAELA",
      },
    ],
    title: "Elder law attorney",
    family: "personal",
    aliases: ["Elder lawyer", "Aging law attorney", "Senior law attorney"],
    short:
      "Advises older adults and their families on long-term care, benefits, capacity and protection from abuse.",
    overview:
      "Elder law attorneys focus on the legal needs that come with aging. They plan for long-term care and public benefits, handle guardianships and powers of attorney, and protect older clients from financial exploitation and neglect.",
    responsibilities: [
      "Planning for long-term care costs and public benefits",
      "Preparing powers of attorney and advance directives",
      "Handling guardianship and conservatorship proceedings",
      "Responding to elder abuse and financial exploitation",
    ],
    exampleDay:
      "An elder law attorney meets an adult child about a parent's care options, reviews a benefits application, and appears at a guardianship hearing in the afternoon.",
    employers: [
      "Small elder law practices",
      "Legal aid programs serving older adults",
      "Area agencies on aging and advocacy groups",
    ],
    industries: ["Professional services", "Health care", "Public interest"],
    lawCourses: [
      "Elder Law",
      "Wills, Trusts and Estates",
      "Health Law",
      "Disability Law",
      "Administrative Law",
    ],
    clinics: ["Elder law clinic", "Medical-legal partnership clinic"],
    internships: [
      "Clerkship at an elder law practice",
      "Internship with a legal aid senior services unit",
    ],
    skills: [
      "Patience and respectful communication",
      "Knowledge of public benefit programs",
      "Working with families",
      "Problem-solving",
    ],
    progression: [
      "Associate or legal aid staff attorney",
      "Experienced practitioner",
      "Practice owner or program director",
    ],
    settings: ["solo", "small_mid_firm", "public_interest"],
    related: ["estate-planning-attorney", "disability-rights-attorney", "healthcare-attorney"],
    areas: ["elder-law", "trusts-estates", "health-law"],
    sources: ["lsc_legal_aid"],
  }),
  attorney({
    slug: "personal-injury-attorney",
    organizations: [
      {
        name: "American Association for Justice (AAJ)",
        url: "https://www.justice.org/",
        focus:
          "Trial lawyers who represent people injured or harmed, mostly plaintiffs in civil cases.",
        readOn: "2026-12-12",
        pageTitle: "Home | AAJ",
      },
    ],
    title: "Personal injury attorney",
    family: "personal",
    aliases: ["PI lawyer", "Injury lawyer", "Plaintiff's attorney", "Tort lawyer"],
    short:
      "Represents people hurt by accidents, defective products or negligence in claims for compensation.",
    overview:
      "Personal injury lawyers help injured people seek compensation from those responsible and their insurers. Plaintiff-side lawyers often work on a contingency basis; defense lawyers represent the people, companies and insurers being sued. The work moves from investigation to negotiation and, when needed, trial.",
    responsibilities: [
      "Investigating accidents and gathering medical records",
      "Working with medical and technical experts",
      "Negotiating with insurers",
      "Filing lawsuits and trying cases",
    ],
    exampleDay:
      "A personal injury lawyer reviews medical records for a new car accident case, sends a settlement demand to an insurer, and preps a client for a deposition the following day.",
    employers: [
      "Plaintiff-side injury firms",
      "Insurance defense firms",
      "Insurance company legal departments",
    ],
    industries: ["Insurance", "Health care", "Professional services"],
    lawCourses: ["Torts", "Evidence", "Civil Procedure", "Remedies", "Trial Advocacy"],
    clinics: ["Civil litigation clinic"],
    internships: ["Clerkship at a plaintiff-side firm", "Clerkship at an insurance defense firm"],
    skills: ["Client empathy", "Negotiation", "Trial advocacy", "Working with experts"],
    progression: ["Associate", "Trial attorney handling own caseload", "Partner or firm owner"],
    settings: ["small_mid_firm", "solo", "large_firm"],
    related: ["trial-attorney", "insurance-attorney", "consumer-protection-attorney"],
    areas: ["personal-injury-tort-law", "insurance-law", "trial-advocacy"],
  }),
  attorney({
    slug: "consumer-protection-attorney",
    organizations: [
      {
        name: "National Association of Consumer Advocates (NACA)",
        url: "https://www.consumeradvocates.org/",
        focus:
          "Attorneys and advocates who represent consumers in cases about unfair business practices.",
        readOn: "2026-12-12",
        pageTitle: "National Association of Consumer Advocates",
      },
    ],
    title: "Consumer protection attorney",
    family: "personal",
    aliases: ["Consumer lawyer", "Consumer rights attorney", "Consumer advocate attorney"],
    short:
      "Represents consumers, or enforces the law, against unfair practices in lending, debt collection and sales.",
    overview:
      "Consumer protection lawyers handle disputes over unfair or deceptive business practices: abusive debt collection, predatory loans, credit reporting errors and defective goods. Some represent individuals or classes of consumers; others enforce consumer laws for government.",
    responsibilities: [
      "Reviewing contracts, loan papers and credit reports",
      "Defending consumers in collection lawsuits",
      "Bringing individual and class claims",
      "Investigating businesses for government enforcement",
    ],
    exampleDay:
      "A consumer lawyer at a legal aid office reviews a client's debt collection lawsuit, drafts an answer raising defenses, and joins a call with a government enforcement attorney about a pattern of complaints.",
    employers: [
      "Legal aid organizations",
      "State attorney general consumer units",
      "Consumer-side law firms",
      "Federal consumer protection agencies",
    ],
    industries: ["Finance", "Public interest", "Government"],
    lawCourses: [
      "Consumer Protection Law",
      "Contracts",
      "Secured Transactions",
      "Civil Procedure",
      "Administrative Law",
    ],
    clinics: ["Consumer law clinic", "Debt defense clinic"],
    internships: [
      "Internship at a state attorney general's consumer unit",
      "Internship at a legal aid consumer project",
    ],
    skills: [
      "Reading financial documents",
      "Litigation",
      "Explaining rights clearly",
      "Investigation",
    ],
    progression: [
      "Staff attorney or associate",
      "Senior attorney or assistant attorney general",
      "Supervising attorney, partner or agency leadership",
    ],
    settings: ["public_interest", "government", "small_mid_firm"],
    related: ["legal-aid-attorney", "banking-finance-attorney", "government-attorney"],
    areas: ["consumer-law", "legal-aid-poverty-law", "banking-financial-services"],
    sources: ["lsc_legal_aid"],
  }),
  attorney({
    slug: "housing-attorney",
    organizations: [
      {
        name: "National Legal Aid & Defender Association (NLADA)",
        url: "https://www.nlada.org/",
        focus:
          "Civil legal aid programs and public defense providers and the lawyers who work in them.",
        readOn: "2026-12-12",
        pageTitle: "Home | National Legal Aid & Defender Association",
      },
    ],
    title: "Housing attorney",
    family: "personal",
    aliases: [
      "Tenant lawyer",
      "Eviction defense attorney",
      "Fair housing attorney",
      "Landlord-tenant attorney",
    ],
    short:
      "Defends tenants facing eviction, enforces fair housing rights or works on affordable housing projects.",
    overview:
      "Housing lawyers work on where people live and on what terms. Many defend tenants in eviction cases and press for repairs; others enforce fair housing protections or help finance and build affordable housing. Landlord-side practitioners handle the same proceedings from the other side.",
    responsibilities: [
      "Defending tenants in eviction proceedings",
      "Negotiating repairs and payment plans",
      "Investigating housing discrimination complaints",
      "Advising on affordable housing development and finance",
    ],
    exampleDay:
      "A legal aid housing attorney covers a morning eviction calendar, negotiating several agreements in the courthouse hallway. In the afternoon she visits an apartment with repair problems and drafts a demand letter to the landlord.",
    employers: [
      "Legal aid organizations",
      "Fair housing nonprofits",
      "Local housing agencies",
      "Firms with real estate and affordable housing practices",
    ],
    industries: ["Public interest", "Real estate", "Government"],
    lawCourses: ["Property", "Housing Law", "Landlord-Tenant Law", "Civil Procedure", "Land Use"],
    clinics: ["Housing or eviction defense clinic", "Community economic development clinic"],
    internships: [
      "Internship at a legal aid housing unit",
      "Internship with a fair housing organization",
    ],
    skills: ["Quick case assessment", "Negotiation", "Client counseling", "Courtroom advocacy"],
    progression: [
      "Staff attorney",
      "Senior or supervising attorney",
      "Program director or agency counsel",
    ],
    settings: ["public_interest", "government", "small_mid_firm"],
    related: ["legal-aid-attorney", "real-estate-attorney", "civil-rights-attorney"],
    areas: ["housing-law", "real-estate-law", "legal-aid-poverty-law"],
    sources: ["lsc_legal_aid"],
  }),
  attorney({
    slug: "education-law-attorney",
    organizations: [
      {
        name: "Education Law Association",
        url: "https://www.educationlaw.org/",
        focus: "Lawyers, educators and scholars who work on law affecting schools and colleges.",
        readOn: "2026-12-12",
        pageTitle: "Home | Education Law Association",
      },
      {
        name: "National School Boards Association (NSBA)",
        url: "https://www.nsba.org/home",
        focus:
          "School boards; its Council of School Attorneys serves lawyers who represent school districts.",
        readOn: "2026-12-12",
        pageTitle: "Home - National School Boards Association",
      },
      {
        name: "National Association of College and University Attorneys (NACUA)",
        url: "https://www.nacua.org/",
        focus: "Lawyers who represent colleges and universities.",
        readOn: "2026-12-12",
        pageTitle: "Home - National Association of College and University Attorneys",
      },
    ],
    title: "Education law attorney",
    family: "personal",
    aliases: ["School law attorney", "Special education attorney", "Higher education counsel"],
    short:
      "Advises schools and colleges, or represents students and families, on rights and obligations in education.",
    overview:
      "Education lawyers work on the rules that govern schools and colleges. Some represent students and families in special education, discipline and discrimination matters; others advise school districts and universities on governance, employment and compliance.",
    responsibilities: [
      "Representing students in special education and discipline proceedings",
      "Advising schools and universities on policy and compliance",
      "Handling discrimination and accommodation complaints",
      "Negotiating with districts and institutions",
    ],
    exampleDay:
      "An education lawyer representing families reviews a student's evaluation records, attends a school meeting about an individualized education program, and drafts a complaint over services that were not provided.",
    employers: [
      "Firms representing school districts",
      "University general counsel offices",
      "Disability and education advocacy nonprofits",
      "Education agencies",
    ],
    industries: ["Education", "Government", "Public interest"],
    lawCourses: [
      "Education Law",
      "Disability Law",
      "Constitutional Law",
      "Administrative Law",
      "Employment Law",
    ],
    clinics: ["Education law or special education clinic", "Children's rights clinic"],
    internships: [
      "Internship in a university general counsel office",
      "Internship with an education advocacy organization",
    ],
    skills: [
      "Advocacy in administrative settings",
      "Working with families",
      "Policy analysis",
      "Negotiation",
    ],
    progression: [
      "Associate or staff attorney",
      "Senior attorney or deputy counsel",
      "Partner, general counsel or advocacy director",
    ],
    settings: ["public_interest", "in_house", "government", "small_mid_firm"],
    related: ["disability-rights-attorney", "civil-rights-attorney", "employment-labor-attorney"],
    areas: ["education-law", "disability-law", "juvenile-law"],
  }),
  attorney({
    slug: "employment-labor-attorney",
    organizations: [
      {
        name: "National Employment Lawyers Association (NELA)",
        url: "https://www.nela.org/",
        focus: "Lawyers who represent workers in employment, labor and civil rights disputes.",
        readOn: "2026-12-12",
        pageTitle: "Home - NELA",
      },
      {
        name: "Labor and Employment Relations Association (LERA)",
        url: "https://www.leraweb.org/",
        focus:
          "Practitioners and scholars in labor and employment relations, including lawyers on both sides.",
        readOn: "2026-12-12",
        pageTitle: "Home",
      },
    ],
    title: "Employment and labor attorney",
    family: "personal",
    aliases: [
      "Employment lawyer",
      "Labor lawyer",
      "Workplace attorney",
      "Labor and employment counsel",
    ],
    short:
      "Advises workers, unions or employers on hiring, pay, discrimination, organizing and workplace disputes.",
    overview:
      "Employment and labor lawyers handle the legal relationship between workers and employers. Employment lawyers deal with discrimination, wages, leave and contracts; labor lawyers work on union organizing and collective bargaining. Practitioners usually represent one side: workers and unions, or management.",
    responsibilities: [
      "Advising on hiring, discipline and termination decisions",
      "Litigating discrimination, retaliation and wage claims",
      "Negotiating collective bargaining agreements",
      "Representing clients before labor and employment agencies",
    ],
    exampleDay:
      "A management-side employment lawyer advises a client on a planned layoff, defends a deposition in a discrimination case and reviews a revised employee handbook. A worker-side lawyer's day might instead begin with intake calls from employees.",
    employers: [
      "Management-side and worker-side law firms",
      "Unions",
      "Corporate human resources and legal departments",
      "Labor and employment agencies",
    ],
    industries: ["Professional services", "Manufacturing", "Health care", "Government"],
    lawCourses: [
      "Employment Law",
      "Labor Law",
      "Employment Discrimination",
      "Employee Benefits",
      "Civil Procedure",
    ],
    clinics: ["Workers' rights clinic", "Employment law clinic"],
    internships: [
      "Summer associate position in a labor and employment group",
      "Internship with a union or labor agency",
    ],
    skills: [
      "Counseling on sensitive matters",
      "Negotiation",
      "Litigation",
      "Knowledge of workplace practices",
    ],
    progression: [
      "Associate or agency attorney",
      "Senior associate or union counsel",
      "Partner, general counsel or agency leadership",
    ],
    settings: ["large_firm", "small_mid_firm", "in_house", "government", "public_interest"],
    related: ["civil-rights-attorney", "in-house-counsel", "disability-rights-attorney"],
    areas: ["labor-employment-law", "employment-law", "labor-law"],
  }),
  attorney({
    slug: "disability-rights-attorney",
    organizations: [
      {
        name: "National Disability Rights Network (NDRN)",
        url: "https://www.ndrn.org/",
        focus:
          "The federally mandated protection and advocacy agencies that represent people with disabilities.",
        readOn: "2026-12-12",
        pageTitle: "National Disability Rights Network - P&A - CAP | NDRN",
      },
    ],
    title: "Disability rights attorney",
    family: "personal",
    aliases: ["Disability lawyer", "Disability rights advocate", "Accessibility attorney"],
    short:
      "Enforces the rights of people with disabilities to access, accommodation, services and equal treatment.",
    overview:
      "Disability rights lawyers represent people with disabilities in matters of access, accommodation, education, employment and public benefits. The work ranges from individual cases to systemic litigation and policy advocacy.",
    responsibilities: [
      "Representing clients in accommodation and access disputes",
      "Bringing systemic and class litigation",
      "Advising on public benefits and community services",
      "Advocating for policy changes with agencies and legislatures",
    ],
    exampleDay:
      "A disability rights attorney meets a client denied a workplace accommodation, reviews an expert's report on an inaccessible public facility and joins a coalition call about proposed agency rules.",
    employers: [
      "Disability rights nonprofits and protection and advocacy organizations",
      "Legal aid programs",
      "Civil rights units in government",
      "Plaintiff-side firms",
    ],
    industries: ["Public interest", "Government", "Education"],
    lawCourses: [
      "Disability Law",
      "Civil Rights Litigation",
      "Employment Discrimination",
      "Education Law",
      "Administrative Law",
    ],
    clinics: ["Disability rights clinic", "Civil rights clinic"],
    internships: [
      "Internship at a disability rights organization",
      "Internship in a government civil rights office",
    ],
    skills: [
      "Client-centered advocacy",
      "Litigation",
      "Policy analysis",
      "Accessible communication",
    ],
    progression: ["Staff attorney or fellow", "Senior attorney", "Litigation or legal director"],
    settings: ["public_interest", "government", "small_mid_firm"],
    related: ["civil-rights-attorney", "education-law-attorney", "elder-law-attorney"],
    areas: ["disability-law", "civil-rights-civil-liberties", "education-law"],
  }),
];
