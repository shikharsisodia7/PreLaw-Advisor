/**
 * PreLaw Advisor's catalog of areas of law.
 *
 * This is an ORIGINAL normalized taxonomy. The reference organizations below publish their
 * own groupings of legal practice; we used those groupings to decide which areas exist and how
 * they relate, and wrote every name, summary and list here ourselves. No description is copied
 * from a source. Areas overlap, no catalog is exhaustive, and nothing here ranks schools.
 *
 * `terms` are phrases that may make a school program a CANDIDATE for an area. A keyword match
 * is never published on its own: see src/ingest/jobs/practice-area-links.ts.
 */

export const TAXONOMY_RETRIEVED_ON = "2026-09-28";

export const AREA_SOURCES = {
  lsac: {
    organization: "Law School Admission Council",
    title: "Fields of Law",
    url: "https://www.lsac.org/discover-law/types-law-programs/fields-law",
  },
  aba_groups: {
    organization: "American Bar Association",
    title: "ABA Member Groups (sections, divisions and forums)",
    url: "https://www.americanbar.org/groups/",
  },
  aba_admin: aba("Section of Administrative Law & Regulatory Practice", "administrative_law"),
  aba_air_space: aba("Forum on Air & Space Law", "air_space"),
  aba_antitrust: aba("Antitrust Law Section", "antitrust_law"),
  aba_business: aba("Business Law Section", "business_law"),
  aba_crsj: aba("Section of Civil Rights and Social Justice", "crsj"),
  aba_communications: aba("Forum on Communications Law", "communications_law"),
  aba_construction: aba("Forum on Construction Law", "construction_industry"),
  aba_criminal: aba("Criminal Justice Section", "criminal_justice"),
  aba_dispute: aba("Section of Dispute Resolution", "dispute_resolution"),
  aba_entertainment: aba("Forum on the Entertainment & Sports Industries", "entertainment_sports"),
  aba_environment: aba(
    "Section of Environment, Energy, and Resources",
    "environment_energy_resources",
  ),
  aba_family: aba("Section of Family Law", "family_law"),
  aba_franchising: aba("Forum on Franchising", "franchising"),
  aba_government: aba("Government and Public Sector Lawyers Division", "government_public"),
  aba_health: aba("Health Law Section", "health_law"),
  aba_infrastructure: aba(
    "Infrastructure and Regulated Industries Section",
    "infrastructure-regulated-industries",
  ),
  aba_ip: aba("Section of Intellectual Property Law", "intellectual_property_law"),
  aba_international: aba("International Law Section", "international_law"),
  aba_labor: aba("Section of Labor and Employment Law", "labor_law"),
  aba_litigation: aba("Litigation Section", "litigation"),
  aba_public_contract: aba("Section of Public Contract Law", "public_contract_law"),
  aba_rpte: aba("Section of Real Property, Trust and Estate Law", "real_property_trust_estate"),
  aba_scitech: aba("Science & Technology Law Section", "science_technology"),
  aba_state_local: aba(
    "Section of State, Local, and Tribal Government Law",
    "state_local_government",
  ),
  aba_tax: aba("Section of Taxation", "taxation"),
  aba_tips: aba("Tort Trial and Insurance Practice Section", "tort_trial_insurance_practice"),
  aba_affordable_housing: aba(
    "Forum on Affordable Housing and Community Development Law",
    "affordable_housing",
  ),
  aba_aging: aba("Commission on Law and Aging", "law_aging"),
  aba_human_rights: aba("Center for Human Rights", "human_rights"),
  aba_public_interest: aba("Public Interest Law", "public_interest"),
  aba_cybersecurity: aba("Cybersecurity Legal Task Force", "cybersecurity"),
  aba_national_security: aba(
    "Standing Committee on Law and National Security",
    "law_national_security",
  ),
  aba_legal_aid: aba(
    "Standing Committee on Legal Aid and Indigent Defense",
    "legal_aid_indigent_defense",
  ),
  aba_military: aba(
    "Standing Committee on Legal Assistance for Military Personnel",
    "legal_assistance_military_personnel",
  ),
  aba_domestic_violence: aba("Commission on Domestic & Sexual Violence", "domestic_violence"),
  uspto_registration: {
    organization: "United States Patent and Trademark Office",
    title: "Becoming a patent practitioner",
    url: "https://www.uspto.gov/learning-and-resources/patent-and-trademark-practitioners/becoming-patent-practitioner",
  },
} as const;

function aba(title: string, path: string) {
  return {
    organization: "American Bar Association",
    title,
    url: `https://www.americanbar.org/groups/${path}/`,
  };
}

export type AreaSourceKey = keyof typeof AREA_SOURCES;

export type AreaSeed = {
  slug: string;
  name: string;
  parent?: string;
  short: string;
  overview: string;
  work: string[];
  settings: string[];
  aliases?: string[];
  /** Phrases that make a program a candidate for this area (lower case). */
  terms?: string[];
  related?: string[];
  sources: AreaSourceKey[];
  featured?: number;
};

const FIRMS = "Law firms of every size";
const GOV = "Federal, state and local government";
const INHOUSE = "In-house legal departments";
const NONPROFIT = "Nonprofit and advocacy organizations";
const LEGAL_AID = "Legal aid and public-interest organizations";
const COURTS = "Courts and judicial chambers";

export const PRACTICE_AREAS: AreaSeed[] = [
  // ── Business, finance and commerce ────────────────────────────────────────
  {
    slug: "business-corporate-law",
    name: "Business & Corporate Law",
    short: "Forming, financing, governing and advising companies.",
    overview:
      "Business lawyers help organizations come into being, raise money, make decisions and stay within the rules that govern them. The work is largely advisory and transactional: structuring an entity, negotiating an agreement, or guiding a board through a significant decision.",
    work: [
      "Choosing and forming business entities",
      "Drafting and negotiating commercial agreements",
      "Advising boards and officers on their duties",
      "Managing legal risk across a company's operations",
    ],
    settings: [FIRMS, INHOUSE, "Startups and venture-backed companies"],
    aliases: ["Corporate Law", "Business Law", "Company Law", "Business Organizations"],
    terms: ["business law", "corporate law", "business and corporate", "transactional law"],
    related: ["tax-law", "commercial-law", "antitrust-competition-law"],
    sources: ["aba_business", "lsac"],
    featured: 1,
  },
  {
    slug: "mergers-acquisitions",
    name: "Mergers & Acquisitions",
    parent: "business-corporate-law",
    short: "Buying, selling and combining companies.",
    overview:
      "M&A lawyers take a deal from a first letter of intent through due diligence, negotiation of the definitive agreement, regulatory clearance and closing. Deals range from the sale of a family business to the combination of public companies.",
    work: [
      "Conducting and coordinating due diligence",
      "Negotiating purchase and merger agreements",
      "Structuring transactions for tax and liability purposes",
    ],
    settings: [FIRMS, INHOUSE, "Private equity and investment firms"],
    aliases: ["M&A", "Mergers and Acquisitions"],
    terms: ["mergers and acquisitions", "mergers & acquisitions"],
    sources: ["aba_business"],
  },
  {
    slug: "securities-capital-markets",
    name: "Securities & Capital Markets",
    parent: "business-corporate-law",
    short: "Raising capital and the rules for selling and trading investments.",
    overview:
      "Securities lawyers advise companies that raise money from investors and the firms that sell and trade those investments. The field combines disclosure work on offerings with counselling on reporting duties and defending enforcement actions.",
    work: [
      "Preparing registration statements and offering documents",
      "Advising public companies on reporting obligations",
      "Representing clients in regulatory investigations",
    ],
    settings: [FIRMS, INHOUSE, "Securities regulators", "Broker-dealers and funds"],
    aliases: ["Securities Law", "Securities Regulation", "Capital Markets"],
    terms: ["securities law", "securities regulation", "capital markets", "investor protection"],
    related: ["white-collar-investigations", "banking-financial-services"],
    sources: ["aba_business", "lsac"],
  },
  {
    slug: "corporate-governance",
    name: "Corporate Governance",
    parent: "business-corporate-law",
    short: "How companies are directed, overseen and held accountable.",
    overview:
      "Governance work concerns the relationship among a company's board, its managers and its owners. Lawyers advise on director duties, shareholder rights, board process and the disclosures that accompany them.",
    work: [
      "Advising boards and board committees",
      "Preparing proxy materials and shareholder communications",
      "Responding to shareholder proposals and activism",
    ],
    settings: [FIRMS, INHOUSE, "Institutional investors"],
    terms: ["corporate governance"],
    sources: ["aba_business"],
  },
  {
    slug: "venture-startup-law",
    name: "Venture & Startup Law",
    parent: "business-corporate-law",
    short: "Legal work for new companies and the investors who fund them.",
    overview:
      "Startup lawyers help founders incorporate, divide equity, protect what they build and raise successive rounds of financing. The same lawyers often represent the funds that invest.",
    work: [
      "Incorporating companies and documenting founder equity",
      "Negotiating seed and venture financings",
      "Drafting equity compensation plans",
    ],
    settings: [FIRMS, INHOUSE, "Venture capital funds", "Law school entrepreneurship clinics"],
    aliases: ["Startup Law", "Entrepreneurship Law", "Venture Capital Law", "Emerging Companies"],
    terms: ["entrepreneurship", "startup", "start-up", "venture capital", "emerging companies"],
    related: ["intellectual-property"],
    sources: ["aba_business"],
  },
  {
    slug: "private-equity-funds",
    name: "Private Equity & Investment Funds",
    parent: "business-corporate-law",
    short: "Forming investment funds and buying, growing and selling companies with their capital.",
    overview:
      "Fund lawyers organize private equity, venture, credit and other investment funds and negotiate terms with the investors who commit money to them. They also work on the buyouts, minority investments and exits those funds make, and on the regulation of the advisers who manage them.",
    work: [
      "Forming funds and negotiating investor terms",
      "Documenting buyouts and growth investments",
      "Advising fund managers on adviser regulation",
    ],
    settings: [FIRMS, "Private equity and investment firms", INHOUSE],
    aliases: ["Private Equity", "Investment Funds", "Fund Formation", "Investment Management Law"],
    terms: ["private equity", "investment funds", "fund formation", "investment management"],
    related: ["venture-startup-law", "mergers-acquisitions", "securities-capital-markets"],
    sources: ["aba_business"],
  },
  {
    slug: "nonprofit-organizations-law",
    name: "Nonprofit & Tax-Exempt Organizations",
    parent: "business-corporate-law",
    short: "Forming and advising charities, foundations and other nonprofits.",
    overview:
      "Nonprofit lawyers guide organizations through formation, recognition of tax-exempt status, governance and the limits on their activities. The work draws on both corporate and tax law.",
    work: [
      "Forming nonprofit entities and seeking tax exemption",
      "Advising boards on fiduciary duties",
      "Counselling on fundraising, lobbying and political-activity limits",
    ],
    settings: [FIRMS, INHOUSE, NONPROFIT],
    aliases: ["Nonprofit Law", "Tax-Exempt Organizations", "Law of Nonprofit Organizations"],
    terms: ["nonprofit", "non-profit", "tax-exempt organizations", "philanthropy"],
    related: ["tax-law"],
    sources: ["aba_business", "aba_tax"],
  },
  {
    slug: "commercial-law",
    name: "Commercial Law",
    short: "Sales, payments, secured lending and everyday business dealings.",
    overview:
      "Commercial law supplies the rules for ordinary commerce: selling goods, paying for them, lending against collateral and shipping. Much of it is codified in the Uniform Commercial Code as adopted by each state.",
    work: [
      "Drafting supply, distribution and sales agreements",
      "Documenting secured loans and perfecting security interests",
      "Resolving disputes over performance and payment",
    ],
    settings: [FIRMS, INHOUSE, "Banks and lenders"],
    aliases: ["Commercial Transactions", "UCC", "Contracts and Commercial Law", "Contract Law"],
    terms: ["commercial law", "commercial transactions"],
    related: ["business-corporate-law", "bankruptcy-restructuring"],
    sources: ["aba_business"],
  },
  {
    slug: "franchise-distribution-law",
    name: "Franchise & Distribution Law",
    parent: "commercial-law",
    short: "The relationship between franchisors, franchisees and distributors.",
    overview:
      "Franchise lawyers prepare the disclosures a franchisor must give, negotiate franchise and distribution agreements and handle disputes when those relationships end.",
    work: [
      "Preparing franchise disclosure documents",
      "Negotiating franchise and dealer agreements",
      "Handling termination and non-renewal disputes",
    ],
    settings: [FIRMS, INHOUSE],
    aliases: ["Franchise Law", "Franchising"],
    terms: ["franchise", "franchising"],
    sources: ["aba_franchising"],
  },
  {
    slug: "banking-financial-services",
    name: "Banking & Financial Services Law",
    short: "Regulation of banks, lenders and the products they offer.",
    overview:
      "Banking lawyers advise financial institutions on the licences, capital rules and consumer protections that apply to them, and document the loans and other products those institutions provide.",
    work: [
      "Advising on bank regulatory compliance",
      "Documenting syndicated and commercial loans",
      "Responding to supervisory examinations and enforcement",
    ],
    settings: [FIRMS, INHOUSE, "Bank regulators", "Banks and lenders"],
    aliases: ["Banking Law", "Financial Services Law", "Financial Regulation", "Finance Law"],
    terms: ["banking law", "financial services", "financial regulation", "banking and finance"],
    related: ["securities-capital-markets", "consumer-law"],
    sources: ["aba_business"],
  },
  {
    slug: "fintech-law",
    name: "FinTech & Digital Assets",
    parent: "banking-financial-services",
    short: "Payments technology, digital assets and new financial products.",
    overview:
      "FinTech lawyers work out how long-standing financial rules apply to new products such as payment apps, online lending and digital assets, often before regulators have settled the answer.",
    work: [
      "Analysing licensing requirements for new products",
      "Advising on anti-money-laundering obligations",
      "Counselling on the treatment of digital assets",
    ],
    settings: [FIRMS, INHOUSE, "Financial regulators"],
    aliases: ["FinTech", "Blockchain Law", "Cryptocurrency Law", "Digital Assets"],
    terms: ["fintech", "blockchain", "cryptocurrency", "digital assets"],
    related: ["technology-law"],
    sources: ["aba_business", "aba_scitech"],
  },
  {
    slug: "bankruptcy-restructuring",
    name: "Bankruptcy & Restructuring",
    short: "Helping people and companies that cannot pay their debts.",
    overview:
      "Bankruptcy lawyers represent debtors, creditors and trustees when debts outrun the ability to pay. Work ranges from a consumer's fresh start to the reorganization of a large company under court supervision.",
    work: [
      "Filing consumer and business bankruptcy cases",
      "Negotiating reorganization plans",
      "Representing creditors and committees",
    ],
    settings: [FIRMS, LEGAL_AID, "Bankruptcy courts and trustees"],
    aliases: ["Bankruptcy Law", "Insolvency", "Restructuring", "Creditors' Rights"],
    terms: ["bankruptcy", "insolvency", "restructuring"],
    related: ["commercial-law", "consumer-law"],
    sources: ["aba_business"],
  },
  {
    slug: "antitrust-competition-law",
    name: "Antitrust & Competition Law",
    short: "Rules that protect competition among businesses.",
    overview:
      "Antitrust lawyers address agreements among competitors, the conduct of dominant firms and mergers that may reduce competition. They counsel companies, review deals and litigate on both sides.",
    work: [
      "Seeking merger clearance from competition authorities",
      "Counselling on pricing and distribution practices",
      "Litigating civil and criminal antitrust cases",
    ],
    settings: [FIRMS, INHOUSE, "Competition enforcement agencies"],
    aliases: ["Antitrust Law", "Competition Law", "Trade Regulation"],
    terms: ["antitrust", "competition law", "trade regulation"],
    related: ["consumer-law", "mergers-acquisitions"],
    sources: ["aba_antitrust"],
  },
  {
    slug: "consumer-law",
    name: "Consumer Law",
    short: "Protecting buyers and borrowers from unfair practices.",
    overview:
      "Consumer lawyers deal with deceptive sales practices, unfair lending, debt collection and defective products. They represent individual consumers, the agencies that enforce the law and the businesses that must comply with it.",
    work: [
      "Defending consumers in debt-collection suits",
      "Bringing unfair-practice and lending claims",
      "Advising businesses on consumer-protection compliance",
    ],
    settings: [LEGAL_AID, "Consumer protection agencies", FIRMS],
    aliases: ["Consumer Protection", "Consumer Protection Law", "Consumer Rights"],
    terms: ["consumer law", "consumer protection", "consumer justice", "consumer rights"],
    related: ["antitrust-competition-law", "banking-financial-services"],
    sources: ["aba_antitrust", "aba_business"],
  },
  {
    slug: "corporate-compliance",
    name: "Corporate Compliance",
    short: "Building the systems that keep an organization within the law.",
    overview:
      "Compliance work is preventive. Lawyers and compliance professionals identify the rules that apply to an organization, write policies, train staff, monitor conduct and investigate when something goes wrong.",
    work: [
      "Designing compliance programs and policies",
      "Conducting internal investigations",
      "Reporting to boards and regulators",
    ],
    settings: [INHOUSE, FIRMS, "Compliance and ethics departments"],
    aliases: ["Compliance", "Regulatory Compliance", "Compliance and Ethics"],
    terms: ["compliance", "corporate compliance", "regulatory compliance"],
    related: ["white-collar-investigations", "administrative-regulatory-law"],
    sources: ["aba_business", "aba_criminal"],
  },
  {
    slug: "insurance-law",
    name: "Insurance Law",
    short: "Coverage, claims and the regulation of insurers.",
    overview:
      "Insurance lawyers interpret policies, litigate disputes over whether a loss is covered and advise insurers on the state rules that govern their business.",
    work: [
      "Analysing coverage under insurance policies",
      "Litigating coverage and bad-faith claims",
      "Advising insurers on regulatory requirements",
    ],
    settings: [FIRMS, "Insurance companies", "State insurance regulators"],
    aliases: ["Insurance Coverage", "Insurance Regulation"],
    terms: ["insurance law", "insurance coverage"],
    related: ["personal-injury-tort-law"],
    sources: ["aba_tips"],
  },
  {
    slug: "tax-law",
    name: "Tax Law",
    short: "Planning for, complying with and disputing taxes.",
    overview:
      "Tax lawyers help individuals, businesses and nonprofits understand what they owe and structure their affairs accordingly. They also represent taxpayers in audits, appeals and court.",
    work: [
      "Structuring transactions for their tax consequences",
      "Representing taxpayers in audits and tax controversies",
      "Advising on state, federal and international taxes",
    ],
    settings: [FIRMS, "Accounting firms", "Tax agencies", INHOUSE],
    aliases: ["Taxation", "Tax", "Federal Income Tax", "Tax Policy"],
    terms: ["tax law", "taxation", "tax clinic", "low income taxpayer", "low-income taxpayer"],
    related: ["trusts-estates", "business-corporate-law", "nonprofit-organizations-law"],
    sources: ["aba_tax", "lsac"],
    featured: 10,
  },

  // ── Intellectual property and technology ─────────────────────────────────
  {
    slug: "intellectual-property",
    name: "Intellectual Property",
    short: "Protecting inventions, creative work, brands and confidential know-how.",
    overview:
      "Intellectual property law gives creators and companies rights in what they invent, write, design and name. Lawyers secure those rights, license them to others and enforce them in litigation.",
    work: [
      "Securing patents, trademarks and copyrights",
      "Licensing technology and creative work",
      "Litigating infringement disputes",
    ],
    settings: [FIRMS, INHOUSE, "Universities and research institutions", GOV],
    aliases: ["IP", "IP Law", "Intellectual Property Law"],
    terms: ["intellectual property", "ip law", "ip clinic"],
    related: ["technology-law", "entertainment-law", "venture-startup-law"],
    sources: ["aba_ip", "lsac"],
    featured: 5,
  },
  {
    slug: "patent-law",
    name: "Patent Law",
    parent: "intellectual-property",
    short: "Rights in inventions, from application to enforcement.",
    overview:
      "Patent lawyers help inventors obtain patents and help companies assert or defend against them. Representing applicants before the patent office requires separate registration, which is open to people with qualifying scientific or technical training.",
    work: [
      "Drafting and prosecuting patent applications",
      "Assessing patentability and freedom to operate",
      "Litigating patent infringement and validity",
    ],
    settings: [FIRMS, INHOUSE, "Patent offices", "University technology-transfer offices"],
    aliases: ["Patents", "Patent Prosecution", "Patent Litigation"],
    terms: ["patent"],
    sources: ["aba_ip", "uspto_registration"],
  },
  {
    slug: "trademark-law",
    name: "Trademark Law",
    parent: "intellectual-property",
    short: "Protecting the names and symbols that identify a business.",
    overview:
      "Trademark lawyers clear and register brand names, logos and other identifiers, and act when another's use is likely to confuse customers.",
    work: [
      "Clearing and registering marks",
      "Policing infringement and counterfeiting",
      "Handling opposition and cancellation proceedings",
    ],
    settings: [FIRMS, INHOUSE],
    aliases: ["Trademarks", "Trademark and Unfair Competition", "Brand Protection"],
    terms: ["trademark"],
    sources: ["aba_ip"],
  },
  {
    slug: "copyright-law",
    name: "Copyright Law",
    parent: "intellectual-property",
    short: "Rights in writing, music, film, software and other creative work.",
    overview:
      "Copyright lawyers advise authors, artists, publishers and technology companies on who owns a work, how it may be used and what counts as infringement or fair use.",
    work: [
      "Registering and licensing creative works",
      "Advising on fair use and permissions",
      "Litigating infringement claims",
    ],
    settings: [FIRMS, INHOUSE, "Publishers, studios and labels"],
    aliases: ["Copyright", "Copyrights"],
    terms: ["copyright"],
    related: ["entertainment-law", "media-communications-law"],
    sources: ["aba_ip"],
  },
  {
    slug: "trade-secret-law",
    name: "Trade Secret Law",
    parent: "intellectual-property",
    short: "Protecting valuable information that is kept confidential.",
    overview:
      "Trade secret lawyers help companies keep formulas, methods and customer information confidential, and bring or defend claims when that information is taken.",
    work: [
      "Drafting confidentiality and restrictive-covenant agreements",
      "Designing trade-secret protection programs",
      "Litigating misappropriation claims",
    ],
    settings: [FIRMS, INHOUSE],
    aliases: ["Trade Secrets"],
    terms: ["trade secret"],
    related: ["employment-law"],
    sources: ["aba_ip"],
  },
  {
    slug: "technology-law",
    name: "Technology Law",
    short: "Legal questions raised by software, data, platforms and new tools.",
    overview:
      "Technology lawyers advise on how products are built, licensed and governed. The field cuts across contracts, intellectual property, privacy and regulation, and changes as the technology does.",
    work: [
      "Negotiating software and cloud agreements",
      "Advising on platform liability and content rules",
      "Counselling product teams on regulatory risk",
    ],
    settings: [FIRMS, INHOUSE, "Technology companies", GOV],
    aliases: [
      "Tech Law",
      "Law and Technology",
      "Internet Law",
      "Cyberlaw",
      "Information Law",
      "Internet Governance",
    ],
    terms: [
      "technology law",
      "law and technology",
      "law & technology",
      "internet law",
      "cyberlaw",
      "cyber law",
      "innovation",
    ],
    related: ["intellectual-property", "media-communications-law"],
    sources: ["aba_scitech"],
    featured: 4,
  },
  {
    slug: "artificial-intelligence-law",
    name: "Artificial Intelligence Law",
    parent: "technology-law",
    short: "Governing how automated systems are built and used.",
    overview:
      "Lawyers working on artificial intelligence advise on the data used to train systems, accountability for automated decisions and emerging rules specific to the technology.",
    work: [
      "Advising on the governance of automated decision systems",
      "Assessing intellectual property questions in training data and outputs",
      "Tracking and applying new AI regulation",
    ],
    settings: [FIRMS, INHOUSE, "Technology companies", "Policy organizations"],
    aliases: ["AI Law", "AI and the Law", "Law of Artificial Intelligence", "AI Governance"],
    terms: ["artificial intelligence", "ai law", "ai and the law", "ai governance", "ai policy"],
    sources: ["aba_scitech"],
  },
  {
    slug: "data-privacy-law",
    name: "Data Privacy Law",
    parent: "technology-law",
    short: "How personal information may be collected, used and shared.",
    overview:
      "Privacy lawyers help organizations handle personal information lawfully under sector-specific, state and international rules, and respond when individuals exercise their rights.",
    work: [
      "Drafting privacy notices and data agreements",
      "Conducting privacy impact assessments",
      "Responding to regulator inquiries",
    ],
    settings: [FIRMS, INHOUSE, "Privacy and consumer regulators"],
    aliases: ["Privacy Law", "Information Privacy", "Data Protection", "Privacy"],
    terms: ["privacy law", "privacy", "data protection", "information privacy"],
    related: ["cybersecurity-law", "health-law"],
    sources: ["aba_scitech"],
  },
  {
    slug: "cybersecurity-law",
    name: "Cybersecurity Law",
    parent: "technology-law",
    short: "Legal duties to secure systems and respond to breaches.",
    overview:
      "Cybersecurity lawyers prepare organizations for security incidents, direct the legal response to a breach and advise on the reporting duties that follow.",
    work: [
      "Preparing incident response plans",
      "Managing breach notification",
      "Advising on security obligations in contracts and regulation",
    ],
    settings: [FIRMS, INHOUSE, GOV, "National security agencies"],
    aliases: ["Cybersecurity", "Cyber Security Law", "Information Security Law"],
    terms: ["cybersecurity", "cyber security", "information security"],
    related: ["national-security-law"],
    sources: ["aba_cybersecurity", "aba_scitech"],
  },

  // ── Media, entertainment and sports ──────────────────────────────────────
  {
    slug: "media-communications-law",
    name: "Media & Communications Law",
    short: "Speech, publishing, broadcasting and telecommunications.",
    overview:
      "Media lawyers advise publishers, broadcasters and platforms on defamation, access to information and newsgathering. Communications lawyers work with the rules that govern broadcast, cable and telecommunications providers.",
    work: [
      "Reviewing content before publication",
      "Defending defamation and privacy claims",
      "Advising on communications licensing and regulation",
    ],
    settings: [FIRMS, INHOUSE, "News organizations", "Communications regulators"],
    aliases: [
      "Media Law",
      "Communications Law",
      "First Amendment Law",
      "Telecommunications Law",
      "Press Law",
    ],
    terms: [
      "media law",
      "communications law",
      "first amendment",
      "telecommunications",
      "press freedom",
    ],
    related: ["constitutional-law", "entertainment-law", "technology-law"],
    sources: ["aba_communications"],
  },
  {
    slug: "entertainment-law",
    name: "Entertainment Law",
    short: "Legal work for film, television, music, publishing and the arts.",
    overview:
      "Entertainment lawyers negotiate the agreements behind creative projects, protect the rights of the people who make them and resolve disputes over credit and payment.",
    work: [
      "Negotiating talent, production and distribution agreements",
      "Clearing rights for creative projects",
      "Advising artists on royalties and ownership",
    ],
    settings: [FIRMS, INHOUSE, "Studios, labels and agencies"],
    aliases: ["Entertainment and Media Law", "Music Law", "Film Law", "Art Law", "Arts Law"],
    terms: ["entertainment law", "entertainment", "music law", "art law", "arts law", "film"],
    related: ["sports-law", "copyright-law", "media-communications-law"],
    sources: ["aba_entertainment", "lsac"],
    featured: 11,
  },
  {
    slug: "sports-law",
    name: "Sports Law",
    short: "Legal issues in amateur and professional athletics.",
    overview:
      "Sports lawyers represent athletes, teams, leagues and institutions. The work draws on contract, labor, antitrust and intellectual property law applied to athletics.",
    work: [
      "Negotiating player and endorsement contracts",
      "Advising on league rules and eligibility",
      "Handling disciplinary and arbitration proceedings",
    ],
    settings: [FIRMS, "Teams, leagues and athletic departments", "Player associations"],
    aliases: ["Sports and Entertainment Law", "Athletics Law"],
    terms: ["sports law", "sports"],
    related: ["entertainment-law", "labor-law"],
    sources: ["aba_entertainment", "lsac"],
  },

  // ── Public law ────────────────────────────────────────────────────────────
  {
    slug: "constitutional-law",
    name: "Constitutional Law",
    short: "The structure of government and the rights it must respect.",
    overview:
      "Constitutional lawyers litigate and advise on the limits of government power and the rights of individuals. The work appears in civil rights suits, criminal appeals and challenges to legislation.",
    work: [
      "Litigating challenges to laws and government action",
      "Briefing constitutional questions on appeal",
      "Advising legislators and agencies on constitutional limits",
    ],
    settings: [GOV, NONPROFIT, FIRMS, "Academia"],
    aliases: ["Con Law", "Constitutional Litigation"],
    terms: ["constitutional law", "constitutional litigation", "constitution"],
    related: ["civil-rights-civil-liberties", "appellate-practice"],
    sources: ["aba_crsj"],
  },
  {
    slug: "civil-rights-civil-liberties",
    name: "Civil Rights & Civil Liberties",
    short: "Enforcing equal treatment and protecting individual freedoms.",
    overview:
      "Civil rights lawyers challenge discrimination and unlawful government conduct in areas such as voting, housing, education, policing and employment.",
    work: [
      "Bringing discrimination and misconduct claims",
      "Pursuing systemic reform through litigation",
      "Advocating before legislatures and agencies",
    ],
    settings: [NONPROFIT, GOV, FIRMS, LEGAL_AID],
    aliases: ["Civil Rights", "Civil Liberties", "Civil Rights Law", "Racial Justice"],
    terms: [
      "civil rights",
      "civil liberties",
      "racial justice",
      "social justice",
      "equal justice",
      "disability rights",
    ],
    related: ["constitutional-law", "public-interest-law", "human-rights-law"],
    sources: ["aba_crsj", "lsac"],
    featured: 3,
  },
  {
    slug: "administrative-regulatory-law",
    name: "Administrative & Regulatory Law",
    short: "How government agencies make and enforce rules.",
    overview:
      "Administrative lawyers work with the agencies that carry out legislation. They take part in rulemaking, represent clients in agency proceedings and challenge or defend agency decisions in court.",
    work: [
      "Commenting on and challenging proposed rules",
      "Representing clients in agency adjudications",
      "Advising regulated businesses on compliance",
    ],
    settings: [GOV, FIRMS, INHOUSE, NONPROFIT],
    aliases: ["Administrative Law", "Regulatory Law", "Regulatory Practice"],
    terms: ["administrative law", "regulatory law", "regulatory practice", "regulation"],
    related: ["government-public-sector-law", "corporate-compliance"],
    sources: ["aba_admin"],
  },
  {
    slug: "government-public-sector-law",
    name: "Government & Public Sector Law",
    short: "Lawyering for and within public institutions.",
    overview:
      "Government lawyers advise officials, draft legislation and rules, and represent public bodies in court. They work at every level, from city attorney offices to federal departments.",
    work: [
      "Advising officials and agencies",
      "Drafting legislation and regulations",
      "Representing government bodies in litigation",
    ],
    settings: [GOV, "Legislative offices", "Attorney general and city attorney offices"],
    aliases: [
      "Public Sector Law",
      "Government Lawyering",
      "Legislation and Regulation",
      "Legislative Practice",
      "Legislative Drafting",
      "Public Policy Practice",
    ],
    terms: ["government law", "public sector", "legislation", "legislative", "public policy"],
    related: ["administrative-regulatory-law", "municipal-local-government-law"],
    sources: ["aba_government"],
  },
  {
    slug: "municipal-local-government-law",
    name: "Municipal & Local Government Law",
    parent: "government-public-sector-law",
    short: "The powers and duties of cities, counties and special districts.",
    overview:
      "Municipal lawyers advise local governments on their authority, finances, land use decisions and public services, and represent them in disputes.",
    work: [
      "Advising councils and local boards",
      "Drafting ordinances",
      "Handling public finance and procurement questions",
    ],
    settings: ["City and county attorney offices", FIRMS, "Special districts"],
    aliases: ["Municipal Law", "Local Government Law", "State and Local Government Law"],
    terms: ["municipal law", "local government", "state and local government"],
    related: ["land-use-zoning"],
    sources: ["aba_state_local", "lsac"],
  },
  {
    slug: "government-contracts-law",
    name: "Government Contracts",
    parent: "government-public-sector-law",
    short: "Buying and selling goods and services to public agencies.",
    overview:
      "Government contracts lawyers help businesses compete for public contracts, comply with the special rules that attach to them and resolve protests and claims.",
    work: [
      "Advising on bids and proposals",
      "Litigating bid protests",
      "Counselling on contract compliance and claims",
    ],
    settings: [FIRMS, INHOUSE, GOV],
    aliases: ["Public Contract Law", "Procurement Law", "Government Procurement"],
    terms: ["government contracts", "public contract", "procurement law"],
    sources: ["aba_public_contract"],
  },
  {
    slug: "election-law",
    name: "Election Law",
    short: "Voting, campaigns and the conduct of elections.",
    overview:
      "Election lawyers work on voting rights, redistricting, campaign finance and the administration of elections, representing voters, candidates, parties and election officials.",
    work: [
      "Litigating voting rights and redistricting cases",
      "Advising campaigns on finance rules",
      "Counselling election administrators",
    ],
    settings: [NONPROFIT, GOV, FIRMS, "Campaigns and political organizations"],
    aliases: [
      "Voting Rights",
      "Election Law and Voting Rights",
      "Campaign Finance Law",
      "Political Law",
      "Lobbying Compliance",
    ],
    terms: ["election law", "voting rights", "campaign finance", "democracy"],
    related: ["civil-rights-civil-liberties", "constitutional-law"],
    sources: ["aba_crsj"],
  },
  {
    slug: "education-law",
    name: "Education Law",
    short: "The rights and duties of students, families, schools and universities.",
    overview:
      "Education lawyers work on student rights, special education, school discipline, funding and the governance of schools and universities.",
    work: [
      "Representing students in special education and discipline matters",
      "Advising schools and universities on compliance",
      "Litigating school funding and access cases",
    ],
    settings: ["School districts and universities", LEGAL_AID, GOV, FIRMS],
    aliases: ["School Law", "Higher Education Law", "Special Education Law"],
    terms: ["education law", "special education", "school law", "higher education law"],
    related: ["juvenile-law", "civil-rights-civil-liberties"],
    sources: ["lsac", "aba_crsj"],
  },
  {
    slug: "national-security-law",
    name: "National Security Law",
    short: "Law governing defense, intelligence and emergency powers.",
    overview:
      "National security lawyers advise on the use of military force, intelligence collection, sanctions and the balance between security and individual rights.",
    work: [
      "Advising defense and intelligence agencies",
      "Counselling on sanctions and export controls",
      "Litigating surveillance and detention issues",
    ],
    settings: [GOV, "Military legal offices", FIRMS, NONPROFIT],
    aliases: ["National Security", "Homeland Security Law", "Law of Armed Conflict"],
    terms: ["national security", "homeland security", "counterterrorism"],
    related: ["military-veterans-law", "cybersecurity-law", "international-law"],
    sources: ["aba_national_security"],
  },
  {
    slug: "military-veterans-law",
    name: "Military & Veterans Law",
    short: "Legal matters affecting service members and veterans.",
    overview:
      "Military lawyers serve as judge advocates handling justice, operations and legal assistance. Veterans lawyers help former service members obtain benefits and correct their records.",
    work: [
      "Prosecuting and defending courts-martial",
      "Providing legal assistance to service members",
      "Representing veterans in benefits claims",
    ],
    settings: ["Judge Advocate General's Corps", LEGAL_AID, "Veterans service organizations"],
    aliases: ["Military Law", "Veterans Law", "Veterans Benefits", "JAG"],
    terms: ["veterans", "military law", "military justice", "servicemember", "service member"],
    related: ["national-security-law"],
    sources: ["aba_military"],
  },
  {
    slug: "native-american-tribal-law",
    name: "Native American & Tribal Law",
    short: "Tribal sovereignty and the law between tribes, states and the United States.",
    overview:
      "Lawyers in this field work on tribal governance, jurisdiction, treaty rights, natural resources and economic development. Federal Indian law governs the relationship among governments; tribal law is the law each nation makes for itself.",
    work: [
      "Advising tribal governments and enterprises",
      "Litigating jurisdiction and treaty rights",
      "Practising in tribal courts",
    ],
    settings: ["Tribal governments and courts", GOV, FIRMS, NONPROFIT],
    aliases: [
      "Indian Law",
      "Federal Indian Law",
      "Tribal Law",
      "American Indian Law",
      "Indigenous Peoples Law",
      "Native American Law",
    ],
    terms: [
      "indian law",
      "tribal law",
      "native american",
      "american indian",
      "indigenous",
      "tribal justice",
    ],
    related: ["environmental-law", "natural-resources-law"],
    sources: ["aba_state_local", "aba_crsj"],
  },

  // ── Criminal law ──────────────────────────────────────────────────────────
  {
    slug: "criminal-law",
    name: "Criminal Law",
    short: "Prosecuting and defending people accused of crimes.",
    overview:
      "Criminal lawyers work on either side of a prosecution, from investigation and charging through trial, sentencing and appeal. Many spend a large share of their time in court.",
    work: [
      "Investigating and charging or defending criminal cases",
      "Negotiating pleas and trying cases",
      "Handling sentencing and post-conviction matters",
    ],
    settings: [
      "Prosecutors' offices",
      "Public defender offices",
      "Private defense firms",
      NONPROFIT,
    ],
    aliases: ["Criminal Justice", "Criminal Practice", "Criminal Procedure"],
    terms: ["criminal law", "criminal justice", "criminal practice"],
    related: ["juvenile-law", "white-collar-investigations"],
    sources: ["aba_criminal", "lsac"],
    featured: 2,
  },
  {
    slug: "criminal-defense",
    name: "Criminal Defense",
    parent: "criminal-law",
    short: "Representing people accused or convicted of crimes.",
    overview:
      "Defense lawyers protect the rights of the accused at every stage. Public defenders represent people who cannot afford counsel; private defense lawyers take retained clients.",
    work: [
      "Advising clients after arrest and at arraignment",
      "Challenging evidence and negotiating pleas",
      "Trying cases and advocating at sentencing",
    ],
    settings: ["Public defender offices", "Private defense firms", NONPROFIT],
    aliases: ["Public Defense", "Indigent Defense", "Defense Practice"],
    terms: [
      "criminal defense",
      "defender",
      "public defender",
      "indigent defense",
      "defense clinic",
    ],
    sources: ["aba_criminal", "aba_legal_aid"],
  },
  {
    slug: "criminal-prosecution",
    name: "Criminal Prosecution",
    parent: "criminal-law",
    short: "Representing the public in criminal cases.",
    overview:
      "Prosecutors decide whether to bring charges and then present the case for the government. They work in local district attorney offices, state attorney general offices and federal offices.",
    work: [
      "Reviewing investigations and making charging decisions",
      "Presenting cases to grand juries and at trial",
      "Working with victims and witnesses",
    ],
    settings: [
      "District attorney offices",
      "State attorney general offices",
      "Federal prosecutors",
    ],
    aliases: ["Prosecutorial Practice"],
    terms: ["prosecution", "prosecutor", "prosecutorial"],
    sources: ["aba_criminal"],
  },
  {
    slug: "post-conviction-innocence",
    name: "Post-Conviction & Innocence Work",
    parent: "criminal-law",
    short: "Challenging convictions and sentences after trial.",
    overview:
      "Post-conviction lawyers reinvestigate cases, pursue appeals and habeas petitions, and seek relief for people who were wrongly convicted or excessively sentenced.",
    work: [
      "Reinvestigating closed cases",
      "Filing habeas and clemency petitions",
      "Litigating claims of wrongful conviction",
    ],
    settings: [NONPROFIT, "Public defender offices", "Law school clinics"],
    aliases: ["Innocence Project", "Wrongful Convictions", "Habeas Corpus", "Capital Defense"],
    terms: [
      "innocence",
      "wrongful conviction",
      "post-conviction",
      "postconviction",
      "habeas",
      "capital punishment",
      "death penalty",
      "clemency",
      "reentry",
      "re-entry",
      "expungement",
    ],
    sources: ["aba_criminal"],
  },
  {
    slug: "white-collar-investigations",
    name: "White Collar & Investigations",
    parent: "criminal-law",
    short: "Fraud, corruption and other financial or regulatory offenses.",
    overview:
      "White collar lawyers represent companies and individuals in government investigations and prosecutions of non-violent offenses, and conduct internal investigations for organizations.",
    work: [
      "Defending clients in government investigations",
      "Conducting internal investigations",
      "Negotiating resolutions with enforcement agencies",
    ],
    settings: [FIRMS, "Federal and state prosecutors", INHOUSE],
    aliases: ["White Collar Crime", "White Collar Defense", "Government Investigations"],
    terms: ["white collar", "white-collar", "financial crime", "corruption"],
    related: ["corporate-compliance", "securities-capital-markets"],
    sources: ["aba_criminal"],
  },

  // ── Dispute resolution ────────────────────────────────────────────────────
  {
    slug: "litigation",
    name: "Litigation",
    short: "Resolving disputes through the courts.",
    overview:
      "Litigators represent clients in lawsuits from the first pleading through discovery, motions, trial and appeal. Litigation is a skill set used across nearly every area of law.",
    work: [
      "Drafting pleadings and motions",
      "Taking discovery and depositions",
      "Negotiating settlements and trying cases",
    ],
    settings: [FIRMS, GOV, LEGAL_AID, INHOUSE],
    aliases: [
      "Civil Litigation",
      "Complex Litigation",
      "Commercial Litigation",
      "Federal Practice",
    ],
    terms: ["civil litigation", "complex litigation", "litigation"],
    related: ["alternative-dispute-resolution"],
    sources: ["aba_litigation"],
  },
  {
    slug: "trial-advocacy",
    name: "Trial Advocacy",
    parent: "litigation",
    short: "The craft of presenting a case to a judge or jury.",
    overview:
      "Trial advocacy is the practice of examining witnesses, introducing evidence and arguing to a fact-finder. Law schools teach it through simulation courses, competitions and clinics.",
    work: [
      "Examining and cross-examining witnesses",
      "Delivering opening statements and closing arguments",
      "Arguing evidentiary questions",
    ],
    settings: [FIRMS, "Prosecutors' offices", "Public defender offices"],
    aliases: ["Trial Practice", "Advocacy", "Mock Trial"],
    terms: ["trial advocacy", "trial practice", "advocacy", "mock trial", "trial team"],
    sources: ["aba_litigation"],
  },
  {
    slug: "appellate-practice",
    name: "Appellate Practice",
    parent: "litigation",
    short: "Arguing to higher courts that a decision should stand or change.",
    overview:
      "Appellate lawyers review the record of a case, write briefs on the legal questions and argue before panels of judges. The work is research- and writing-intensive.",
    work: ["Identifying issues for appeal", "Writing appellate briefs", "Presenting oral argument"],
    settings: [FIRMS, GOV, NONPROFIT, COURTS],
    aliases: ["Appellate Advocacy", "Appeals", "Supreme Court Practice", "Moot Court"],
    terms: ["appellate", "supreme court", "moot court", "appeals"],
    related: ["constitutional-law"],
    sources: ["aba_litigation"],
  },
  {
    slug: "alternative-dispute-resolution",
    name: "Alternative Dispute Resolution",
    short: "Resolving disputes through negotiation, mediation and arbitration.",
    overview:
      "Dispute resolution lawyers help parties reach agreement without a trial, or represent them before an arbitrator. Some serve as neutral mediators or arbitrators themselves.",
    work: [
      "Representing clients in mediation and arbitration",
      "Serving as a neutral",
      "Designing dispute resolution systems",
    ],
    settings: [FIRMS, COURTS, "Dispute resolution providers", "Community mediation centers"],
    aliases: ["ADR", "Dispute Resolution", "Mediation", "Arbitration", "Negotiation"],
    terms: [
      "dispute resolution",
      "mediation",
      "arbitration",
      "negotiation",
      "conflict resolution",
      "restorative justice",
    ],
    related: ["litigation"],
    sources: ["aba_dispute"],
  },
  {
    slug: "personal-injury-tort-law",
    name: "Personal Injury & Tort Law",
    short: "Compensation for harm caused by another's conduct.",
    overview:
      "Tort lawyers represent people who have been injured and those alleged to be responsible. Cases involve accidents, defective products, professional negligence and similar harms.",
    work: [
      "Investigating claims and damages",
      "Negotiating with insurers",
      "Trying injury and product cases",
    ],
    settings: ["Plaintiffs' firms", "Insurance defense firms", "Insurance companies"],
    aliases: [
      "Tort Law",
      "Personal Injury",
      "Torts",
      "Products Liability",
      "Medical Malpractice",
      "Mass Torts",
    ],
    terms: ["personal injury", "tort", "products liability", "medical malpractice"],
    related: ["insurance-law", "litigation"],
    sources: ["aba_tips"],
  },

  // ── People and families ───────────────────────────────────────────────────
  {
    slug: "family-law",
    name: "Family Law",
    short: "Marriage, divorce, custody, support and adoption.",
    overview:
      "Family lawyers guide clients through changes in family relationships. The work combines negotiation and litigation with close attention to clients under strain.",
    work: [
      "Handling divorce and separation",
      "Resolving custody and support",
      "Completing adoptions and guardianships",
    ],
    settings: ["Small and mid-size firms", LEGAL_AID, COURTS, GOV],
    aliases: ["Domestic Relations", "Matrimonial Law", "Family Justice"],
    terms: ["family law", "family justice", "domestic relations", "family court", "adoption"],
    related: ["juvenile-law", "elder-law", "domestic-violence-law"],
    sources: ["aba_family", "lsac"],
  },
  {
    slug: "juvenile-law",
    name: "Juvenile & Children's Law",
    short: "Representing children in delinquency, welfare and related matters.",
    overview:
      "Juvenile lawyers represent young people charged with offenses and children involved in abuse, neglect or custody proceedings. The systems involved differ in purpose and procedure from adult courts.",
    work: [
      "Defending youth in delinquency proceedings",
      "Representing children in dependency cases",
      "Advocating for services and education",
    ],
    settings: ["Public defender offices", LEGAL_AID, NONPROFIT, "Child welfare agencies"],
    aliases: [
      "Juvenile Justice",
      "Children's Law",
      "Child Advocacy",
      "Children and the Law",
      "Youth Law",
    ],
    terms: [
      "juvenile",
      "child advocacy",
      "children's",
      "childrens",
      "youth",
      "child welfare",
      "children and",
      "child and family",
    ],
    related: ["family-law", "education-law", "criminal-law"],
    sources: ["aba_family", "aba_criminal", "lsac"],
  },
  {
    slug: "domestic-violence-law",
    name: "Domestic & Gender-Based Violence Law",
    short: "Legal protection and advocacy for survivors of abuse.",
    overview:
      "Lawyers in this field help survivors obtain protective orders, custody, housing and immigration relief, and work to improve how the legal system responds to abuse.",
    work: [
      "Obtaining protective orders",
      "Representing survivors in family and immigration matters",
      "Advocating for policy reform",
    ],
    settings: [LEGAL_AID, NONPROFIT, "Prosecutors' offices"],
    aliases: ["Domestic Violence", "Gender Violence", "Sexual Violence Law"],
    terms: [
      "domestic violence",
      "gender violence",
      "gender-based violence",
      "sexual violence",
      "survivor",
    ],
    related: ["family-law", "immigration-law"],
    sources: ["aba_domestic_violence"],
  },
  {
    slug: "elder-law",
    name: "Elder Law",
    short: "Legal needs that come with aging.",
    overview:
      "Elder lawyers help older adults and their families plan for long-term care, qualify for public benefits, arrange decision-making and guard against exploitation.",
    work: [
      "Planning for long-term care",
      "Arranging guardianship and powers of attorney",
      "Addressing elder abuse and exploitation",
    ],
    settings: ["Small and mid-size firms", LEGAL_AID, GOV],
    aliases: ["Elder Justice", "Law and Aging", "Aging Law"],
    terms: ["elder law", "elder justice", "elder", "aging", "senior"],
    related: ["trusts-estates", "health-law", "disability-law"],
    sources: ["aba_aging", "aba_rpte"],
  },
  {
    slug: "disability-law",
    name: "Disability Law",
    short: "Rights, access and benefits for people with disabilities.",
    overview:
      "Disability lawyers enforce rights to access and accommodation in employment, education, housing and public life, and represent clients seeking disability benefits.",
    work: [
      "Enforcing accommodation and access rights",
      "Representing clients in benefits claims",
      "Advocating for community-based services",
    ],
    settings: [LEGAL_AID, NONPROFIT, GOV],
    aliases: ["Disability Rights Law", "Disability Rights"],
    terms: ["disability", "disabilities", "social security"],
    related: ["civil-rights-civil-liberties", "health-law", "elder-law"],
    sources: ["aba_crsj"],
  },
  {
    slug: "trusts-estates",
    name: "Trusts & Estates",
    short: "Planning for the transfer of property during life and at death.",
    overview:
      "Trusts and estates lawyers draft wills and trusts, administer estates and resolve disputes among heirs. Tax considerations run through much of the planning.",
    work: [
      "Drafting wills, trusts and powers of attorney",
      "Administering estates through probate",
      "Litigating disputes over estates and trusts",
    ],
    settings: ["Small and mid-size firms", FIRMS, "Banks and trust companies"],
    aliases: ["Estate Planning", "Wills and Trusts", "Probate", "Wills, Trusts and Estates"],
    terms: ["estate planning", "trusts and estates", "trusts & estates", "wills", "probate"],
    related: ["tax-law", "elder-law"],
    sources: ["aba_rpte"],
  },

  // ── Work ──────────────────────────────────────────────────────────────────
  {
    slug: "labor-employment-law",
    name: "Labor & Employment Law",
    short: "The legal relationship between employers and the people who work for them.",
    overview:
      "This field covers the workplace from hiring to termination. Employment law concerns the rights of individual workers; labor law concerns unions and collective bargaining.",
    work: [
      "Advising on workplace policies and decisions",
      "Litigating discrimination and wage claims",
      "Negotiating and administering labor agreements",
    ],
    settings: [FIRMS, INHOUSE, "Unions", GOV, LEGAL_AID],
    aliases: ["Employment and Labor Law", "Workplace Law", "Labor and Employment"],
    terms: ["labor and employment", "labor & employment", "employment and labor", "workplace"],
    sources: ["aba_labor", "lsac"],
    featured: 12,
  },
  {
    slug: "employment-law",
    name: "Employment Law",
    parent: "labor-employment-law",
    short: "Individual rights at work: pay, discrimination, leave and safety.",
    overview:
      "Employment lawyers handle claims of discrimination, harassment, unpaid wages and wrongful termination, and advise employers on how to comply with the law.",
    work: [
      "Litigating discrimination and harassment claims",
      "Pursuing or defending wage and hour claims",
      "Drafting employment agreements and handbooks",
    ],
    settings: [FIRMS, INHOUSE, GOV, LEGAL_AID],
    aliases: ["Employment Discrimination", "Workers' Rights", "Wage and Hour Law"],
    terms: [
      "employment law",
      "employment discrimination",
      "workers' rights",
      "worker rights",
      "workers rights",
      "wage",
    ],
    sources: ["aba_labor"],
  },
  {
    slug: "labor-law",
    name: "Labor Law",
    parent: "labor-employment-law",
    short: "Unions, collective bargaining and organizing.",
    overview:
      "Labor lawyers represent unions or employers in organizing campaigns, contract negotiations, grievances and proceedings before labor boards.",
    work: [
      "Negotiating collective bargaining agreements",
      "Handling grievances and arbitrations",
      "Practising before labor relations boards",
    ],
    settings: ["Unions", FIRMS, INHOUSE, "Labor relations agencies"],
    aliases: ["Labor Relations", "Collective Bargaining"],
    terms: ["labor law", "labor relations", "collective bargaining", "union"],
    sources: ["aba_labor"],
  },
  {
    slug: "employee-benefits-law",
    name: "Employee Benefits & Executive Compensation",
    parent: "labor-employment-law",
    short: "Retirement plans, health plans and pay arrangements.",
    overview:
      "Benefits lawyers design and maintain retirement and health plans and advise on executive pay, working at the junction of employment, tax and fiduciary law.",
    work: [
      "Designing retirement and health plans",
      "Advising plan fiduciaries",
      "Structuring executive compensation",
    ],
    settings: [FIRMS, INHOUSE, GOV],
    aliases: ["ERISA", "Employee Benefits", "Executive Compensation"],
    terms: ["employee benefits", "erisa", "executive compensation"],
    related: ["tax-law"],
    sources: ["aba_labor", "aba_tax"],
  },

  // ── Health ────────────────────────────────────────────────────────────────
  {
    slug: "health-law",
    name: "Health Law",
    short: "The law of health care delivery, payment and regulation.",
    overview:
      "Health lawyers advise hospitals, clinicians, insurers and patients in a heavily regulated industry. Work includes transactions, regulatory compliance, reimbursement and patient rights.",
    work: [
      "Advising on health care regulation and reimbursement",
      "Structuring provider transactions",
      "Representing patients seeking care or coverage",
    ],
    settings: [FIRMS, "Hospitals and health systems", GOV, LEGAL_AID],
    aliases: ["Health Care Law", "Healthcare Law", "Health Law and Policy", "Medical Law"],
    terms: [
      "health law",
      "health care law",
      "healthcare law",
      "health policy",
      "health justice",
      "medical-legal",
      "medical legal",
    ],
    related: ["data-privacy-law", "elder-law", "disability-law"],
    sources: ["aba_health", "lsac"],
    featured: 6,
  },
  {
    slug: "bioethics-life-sciences-law",
    name: "Bioethics & Life Sciences Law",
    parent: "health-law",
    short: "Research, medical products and the ethics of new treatments.",
    overview:
      "Lawyers in this field advise on clinical research, the approval of drugs and devices and the ethical questions that new biomedical capabilities raise.",
    work: [
      "Advising on clinical trial regulation",
      "Guiding products through regulatory approval",
      "Counselling research institutions on ethics review",
    ],
    settings: [FIRMS, "Pharmaceutical and device companies", "Research institutions", GOV],
    aliases: [
      "Bioethics",
      "Biotechnology Law",
      "Food and Drug Law",
      "Life Sciences Law",
      "Biolaw",
      "FDA Law",
      "Pharmaceutical Law",
      "Drug and Device Law",
    ],
    terms: [
      "bioethics",
      "biotechnology",
      "biolaw",
      "food and drug",
      "life sciences",
      "genetics",
      "genomics",
    ],
    related: ["patent-law"],
    sources: ["aba_health", "aba_scitech"],
  },
  {
    slug: "mental-health-law",
    name: "Mental Health Law",
    parent: "health-law",
    short: "Rights and treatment of people with mental illness.",
    overview:
      "Mental health lawyers work on civil commitment, treatment rights and the way courts and correctional systems respond to mental illness.",
    work: [
      "Representing clients in commitment proceedings",
      "Advocating for treatment and services",
      "Advising on mental health courts and diversion",
    ],
    settings: [LEGAL_AID, "Public defender offices", GOV, NONPROFIT],
    terms: ["mental health"],
    related: ["disability-law"],
    sources: ["aba_health", "aba_crsj"],
  },

  // ── Environment, energy and land ─────────────────────────────────────────
  {
    slug: "environmental-law",
    name: "Environmental Law",
    short: "Protecting air, water, land and the people who depend on them.",
    overview:
      "Environmental lawyers apply the statutes that limit pollution and protect natural places. They advise regulated businesses, enforce the law for government and bring cases for communities and conservation groups.",
    work: [
      "Advising on permits and compliance",
      "Litigating enforcement and citizen suits",
      "Negotiating cleanup of contaminated sites",
    ],
    settings: [GOV, NONPROFIT, FIRMS, INHOUSE],
    aliases: [
      "Environmental Protection",
      "Environmental Justice",
      "Environmental and Natural Resources Law",
    ],
    terms: ["environmental", "environment", "conservation", "sustainability"],
    related: ["energy-law", "natural-resources-law", "land-use-zoning"],
    sources: ["aba_environment", "lsac"],
    featured: 7,
  },
  {
    slug: "climate-law",
    name: "Climate Change Law",
    parent: "environmental-law",
    short: "Law addressing greenhouse gas emissions and a changing climate.",
    overview:
      "Climate lawyers work on emissions regulation, the transition to cleaner energy, disclosure of climate risk and adaptation to the effects of warming.",
    work: [
      "Advising on emissions and disclosure rules",
      "Litigating climate-related claims",
      "Structuring clean energy and carbon transactions",
    ],
    settings: [NONPROFIT, GOV, FIRMS, INHOUSE],
    aliases: ["Climate Law", "Climate Change"],
    terms: ["climate"],
    sources: ["aba_environment"],
  },
  {
    slug: "natural-resources-law",
    name: "Natural Resources Law",
    parent: "environmental-law",
    short: "Public lands, water, wildlife, minerals and forests.",
    overview:
      "Natural resources lawyers deal with who may use land, water and wildlife and on what terms, often on public lands and in the western states.",
    work: [
      "Advising on the use of public lands",
      "Handling mineral and grazing rights",
      "Litigating wildlife and habitat protection",
    ],
    settings: [GOV, NONPROFIT, FIRMS, "Tribal governments and courts"],
    aliases: [
      "Natural Resources",
      "Public Lands Law",
      "Wildlife Law",
      "Oil and Gas Law",
      "Mining Law",
    ],
    terms: [
      "natural resources",
      "public lands",
      "wildlife",
      "oil and gas",
      "oil & gas",
      "mining",
      "mineral",
    ],
    sources: ["aba_environment", "lsac"],
  },
  {
    slug: "water-law",
    name: "Water Law",
    parent: "environmental-law",
    short: "Rights to use water and duties to protect it.",
    overview:
      "Water lawyers handle the allocation of water among users, the protection of water quality and disputes between states and other governments over shared sources.",
    work: [
      "Securing and transferring water rights",
      "Advising water districts and utilities",
      "Litigating allocation disputes",
    ],
    settings: [GOV, FIRMS, "Water districts and utilities"],
    aliases: ["Water Rights", "Water Resources Law"],
    terms: ["water law", "water rights", "water resources"],
    sources: ["aba_environment"],
  },
  {
    slug: "ocean-coastal-law",
    name: "Ocean & Coastal Law",
    parent: "environmental-law",
    short: "Governing coasts, fisheries and the marine environment.",
    overview:
      "Ocean and coastal lawyers work on fisheries management, coastal development, marine protection and the international rules that govern the seas.",
    work: [
      "Advising on coastal development and permitting",
      "Working on fisheries management",
      "Applying the law of the sea",
    ],
    settings: [GOV, NONPROFIT, FIRMS],
    aliases: ["Ocean Law", "Coastal Law", "Marine Law", "Law of the Sea"],
    terms: ["ocean", "coastal", "marine law", "law of the sea"],
    related: ["admiralty-maritime-law"],
    sources: ["aba_environment"],
  },
  {
    slug: "energy-law",
    name: "Energy Law",
    short: "Producing, moving and selling energy.",
    overview:
      "Energy lawyers advise on electricity and fuel markets, the siting and financing of projects and the regulation of utilities, including the growth of renewable sources.",
    work: [
      "Advising on utility regulation and rates",
      "Developing and financing energy projects",
      "Negotiating power purchase agreements",
    ],
    settings: [FIRMS, INHOUSE, "Utility commissions", "Utilities and developers"],
    aliases: ["Energy Regulation", "Renewable Energy Law", "Utilities Law", "Public Utility Law"],
    terms: ["energy law", "energy", "renewable", "utilities"],
    related: ["environmental-law", "natural-resources-law"],
    sources: ["aba_environment", "aba_infrastructure"],
  },
  {
    slug: "agriculture-food-law",
    name: "Agriculture & Food Law",
    short: "Law from the farm to the table.",
    overview:
      "Agricultural and food lawyers work on farm finance, land, labor and trade, and on the safety, labelling and marketing of food.",
    work: [
      "Advising farms and agricultural businesses",
      "Counselling on food safety and labelling",
      "Working on farm policy and programs",
    ],
    settings: [FIRMS, GOV, INHOUSE, NONPROFIT],
    aliases: ["Agricultural Law", "Food Law", "Food and Agriculture Law", "Food Law and Policy"],
    terms: ["agricultural law", "agriculture", "food law", "food and", "food policy", "farm"],
    related: ["environmental-law"],
    sources: ["aba_environment", "aba_business"],
  },
  {
    slug: "animal-law",
    name: "Animal Law",
    short: "The legal status, protection and welfare of animals.",
    overview:
      "Animal lawyers work on cruelty and welfare statutes, wildlife protection, the treatment of animals in agriculture and research, and disputes involving companion animals.",
    work: [
      "Litigating animal protection cases",
      "Advising on animal welfare regulation",
      "Drafting and advocating for legislation",
    ],
    settings: [NONPROFIT, GOV, FIRMS],
    aliases: ["Animal Rights Law", "Animal Welfare Law", "Animal Protection"],
    terms: ["animal law", "animal"],
    related: ["environmental-law", "agriculture-food-law"],
    sources: ["lsac", "aba_tips"],
  },
  {
    slug: "real-estate-law",
    name: "Real Estate Law",
    short: "Buying, selling, financing, leasing and developing property.",
    overview:
      "Real estate lawyers document the transfer and financing of land and buildings, negotiate leases and guide projects through development.",
    work: [
      "Negotiating purchase and sale agreements",
      "Documenting real estate finance",
      "Drafting commercial and residential leases",
    ],
    settings: [FIRMS, INHOUSE, "Developers and lenders", "Title companies"],
    aliases: ["Property Law", "Real Property", "Real Property Law", "Real Estate Transactions"],
    terms: ["real estate", "real property", "property law"],
    related: ["land-use-zoning", "construction-law", "housing-law"],
    sources: ["aba_rpte", "lsac"],
  },
  {
    slug: "land-use-zoning",
    name: "Land Use & Zoning",
    parent: "real-estate-law",
    short: "Public control over how land may be developed and used.",
    overview:
      "Land use lawyers represent owners, neighbors and governments in decisions about zoning, permits and planning, and in the disputes that follow.",
    work: [
      "Seeking zoning approvals and permits",
      "Advising planning boards",
      "Litigating land use decisions",
    ],
    settings: [FIRMS, "City and county attorney offices", "Developers and lenders"],
    aliases: ["Land Use Law", "Zoning Law", "Land Use Planning", "Urban Planning Law"],
    terms: ["land use", "zoning", "urban planning", "urban law"],
    related: ["municipal-local-government-law", "environmental-law"],
    sources: ["aba_state_local", "aba_rpte"],
  },
  {
    slug: "housing-law",
    name: "Housing & Community Development Law",
    parent: "real-estate-law",
    short: "Tenants' rights, fair housing and affordable housing development.",
    overview:
      "Housing lawyers defend tenants facing eviction, enforce fair housing protections and help build and finance affordable housing and neighborhood projects.",
    work: [
      "Defending tenants in eviction proceedings",
      "Enforcing fair housing protections",
      "Structuring affordable housing developments",
    ],
    settings: [LEGAL_AID, NONPROFIT, GOV, FIRMS],
    aliases: [
      "Housing Law",
      "Landlord-Tenant Law",
      "Fair Housing",
      "Community Development Law",
      "Community Economic Development",
      "Tenants' Rights",
    ],
    terms: [
      "housing",
      "tenant",
      "eviction",
      "community development",
      "community economic development",
      "community enterprise",
      "homeless",
      "foreclosure",
    ],
    related: ["public-interest-law", "civil-rights-civil-liberties"],
    sources: ["aba_affordable_housing", "aba_rpte"],
  },
  {
    slug: "construction-law",
    name: "Construction Law",
    short: "Contracts and disputes in building projects.",
    overview:
      "Construction lawyers draft the agreements among owners, designers and builders and resolve the claims for delay, defects and payment that arise during projects.",
    work: [
      "Drafting construction and design contracts",
      "Resolving delay and defect claims",
      "Handling liens and payment disputes",
    ],
    settings: [FIRMS, INHOUSE, "Contractors and developers"],
    aliases: ["Construction Industry Law"],
    terms: ["construction law", "construction"],
    related: ["real-estate-law"],
    sources: ["aba_construction"],
  },

  // ── International and cross-border ───────────────────────────────────────
  {
    slug: "international-law",
    name: "International Law",
    short: "Law among nations and across borders.",
    overview:
      "International lawyers work with treaties, international institutions and the legal systems of more than one country. Public international law governs states; private international law governs cross-border dealings among people and companies.",
    work: [
      "Advising governments and international organizations",
      "Handling cross-border disputes",
      "Applying treaties and customary law",
    ],
    settings: [GOV, "International organizations", FIRMS, NONPROFIT],
    aliases: [
      "Public International Law",
      "International and Comparative Law",
      "Comparative Law",
      "Global Law",
      "Transnational Law",
    ],
    terms: [
      "international law",
      "international and comparative",
      "comparative law",
      "global law",
      "transnational",
      "international legal",
    ],
    related: ["human-rights-law", "immigration-law", "national-security-law"],
    sources: ["aba_international", "lsac"],
    featured: 9,
  },
  {
    slug: "international-business-trade-law",
    name: "International Business & Trade Law",
    parent: "international-law",
    short: "Cross-border commerce, customs, sanctions and investment.",
    overview:
      "Trade lawyers advise on moving goods, services and capital between countries, including customs rules, export controls, sanctions and trade remedies.",
    work: [
      "Advising on customs and export controls",
      "Handling trade remedy proceedings",
      "Structuring cross-border transactions",
    ],
    settings: [FIRMS, INHOUSE, "Trade agencies"],
    aliases: [
      "International Trade Law",
      "International Business Law",
      "International Business Transactions",
      "Trade Law",
    ],
    terms: [
      "international trade",
      "international business",
      "international commercial",
      "trade law",
    ],
    related: ["business-corporate-law"],
    sources: ["aba_international"],
  },
  {
    slug: "international-arbitration",
    name: "International Arbitration",
    parent: "international-law",
    short: "Resolving cross-border disputes before private tribunals.",
    overview:
      "International arbitration lawyers represent companies and states in disputes decided by arbitral tribunals rather than national courts, under commercial contracts and investment treaties.",
    work: [
      "Representing parties before arbitral tribunals",
      "Enforcing and challenging awards",
      "Drafting arbitration clauses",
    ],
    settings: [FIRMS, "Arbitral institutions", GOV],
    terms: ["international arbitration", "international dispute"],
    related: ["alternative-dispute-resolution"],
    sources: ["aba_international", "aba_dispute"],
  },
  {
    slug: "human-rights-law",
    name: "Human Rights Law",
    parent: "international-law",
    short: "Holding governments and others to international rights standards.",
    overview:
      "Human rights lawyers document abuses, bring cases before domestic and international bodies and advocate for changes in law and practice.",
    work: [
      "Documenting and reporting abuses",
      "Litigating before courts and treaty bodies",
      "Advocating with governments and institutions",
    ],
    settings: [NONPROFIT, "International organizations", GOV, "Academia"],
    aliases: ["International Human Rights", "Human Rights", "Humanitarian Law"],
    terms: ["human rights", "humanitarian", "human trafficking", "anti-trafficking"],
    related: ["civil-rights-civil-liberties", "immigration-law"],
    sources: ["aba_human_rights", "aba_international"],
  },
  {
    slug: "immigration-law",
    name: "Immigration Law",
    short: "Who may enter, stay in and become a citizen of the United States.",
    overview:
      "Immigration lawyers help families, workers, students and people fleeing persecution seek lawful status, and represent clients facing removal.",
    work: [
      "Preparing family and employment petitions",
      "Representing clients in removal proceedings",
      "Pursuing asylum and humanitarian protection",
    ],
    settings: [LEGAL_AID, NONPROFIT, "Small and mid-size firms", GOV, INHOUSE],
    aliases: ["Immigration and Nationality Law", "Asylum Law", "Refugee Law", "Immigrants' Rights"],
    terms: [
      "immigration",
      "immigrant",
      "asylum",
      "refugee",
      "deportation",
      "migration",
      "citizenship",
    ],
    related: ["human-rights-law", "international-law"],
    sources: ["lsac", "aba_crsj"],
    featured: 13,
  },

  // ── Transportation ────────────────────────────────────────────────────────
  {
    slug: "transportation-law",
    name: "Transportation Law",
    short: "Moving people and goods by road, rail, air and sea.",
    overview:
      "Transportation lawyers advise carriers, shippers and agencies on safety regulation, liability, licensing and infrastructure.",
    work: [
      "Advising on safety and licensing rules",
      "Handling cargo and liability claims",
      "Working on infrastructure projects",
    ],
    settings: [FIRMS, INHOUSE, "Transportation agencies"],
    aliases: ["Transportation and Logistics Law"],
    terms: ["transportation law", "transportation"],
    sources: ["aba_infrastructure"],
  },
  {
    slug: "admiralty-maritime-law",
    name: "Admiralty & Maritime Law",
    parent: "transportation-law",
    short: "Shipping, navigation and work at sea.",
    overview:
      "Maritime lawyers handle the carriage of cargo by water, injuries to seafarers, collisions, salvage and marine insurance.",
    work: [
      "Handling cargo and collision claims",
      "Representing injured seafarers or their employers",
      "Advising on vessel finance and marine insurance",
    ],
    settings: [FIRMS, "Shipping companies and insurers", GOV],
    aliases: ["Maritime Law", "Admiralty Law", "Admiralty"],
    terms: ["admiralty", "maritime"],
    related: ["ocean-coastal-law"],
    sources: ["aba_tips"],
  },
  {
    slug: "aviation-space-law",
    name: "Aviation & Space Law",
    parent: "transportation-law",
    short: "Aircraft, airlines, airports and activity in outer space.",
    overview:
      "Aviation lawyers work on airline regulation, aircraft finance and accident liability. Space lawyers address launches, satellites and commercial activity beyond the atmosphere.",
    work: [
      "Advising on aviation regulation",
      "Documenting aircraft finance and leasing",
      "Counselling commercial space operators",
    ],
    settings: [FIRMS, INHOUSE, "Aviation and space agencies"],
    aliases: ["Air and Space Law", "Aviation Law", "Space Law", "Aerospace Law"],
    terms: ["aviation", "space law", "air and space", "aerospace"],
    sources: ["aba_air_space"],
  },

  // ── Public interest ───────────────────────────────────────────────────────
  {
    slug: "public-interest-law",
    name: "Public Interest Law",
    short: "Legal work for people and causes that would otherwise go unrepresented.",
    overview:
      "Public interest lawyers serve clients who cannot afford counsel and pursue causes that benefit the public. It describes a purpose more than a subject: the work spans housing, benefits, immigration, civil rights and more.",
    work: [
      "Representing clients who cannot afford counsel",
      "Bringing impact litigation",
      "Advocating for policy change",
    ],
    settings: [LEGAL_AID, NONPROFIT, GOV, "Public defender offices"],
    aliases: ["Public Interest", "Public Service Law", "Social Justice Lawyering", "Pro Bono"],
    terms: ["public interest", "public service", "pro bono", "access to justice"],
    related: ["civil-rights-civil-liberties", "housing-law", "immigration-law"],
    sources: ["aba_public_interest", "aba_crsj"],
    featured: 8,
  },
  {
    slug: "legal-aid-poverty-law",
    name: "Legal Aid & Poverty Law",
    parent: "public-interest-law",
    short: "Civil legal help for people with low incomes.",
    overview:
      "Legal aid lawyers help clients keep housing, income, health coverage and safety. They handle individual cases in volume and identify the patterns that call for broader advocacy.",
    work: [
      "Representing clients in housing, benefits and family matters",
      "Staffing advice clinics and hotlines",
      "Pursuing systemic advocacy",
    ],
    settings: [LEGAL_AID, NONPROFIT, "Law school clinics"],
    aliases: [
      "Poverty Law",
      "Legal Aid",
      "Legal Services",
      "Public Benefits Law",
      "Economic Justice",
    ],
    terms: [
      "poverty law",
      "legal aid",
      "legal services",
      "public benefits",
      "economic justice",
      "low-income",
      "low income",
    ],
    related: ["housing-law", "consumer-law"],
    sources: ["aba_legal_aid"],
  },
  {
    slug: "gender-sexuality-law",
    name: "Gender, Sexuality & the Law",
    parent: "civil-rights-civil-liberties",
    short: "Equality and rights relating to sex, gender and sexual orientation.",
    overview:
      "Lawyers in this field work on discrimination, family recognition, reproductive rights and access to health care as they relate to sex, gender identity and sexual orientation.",
    work: [
      "Litigating discrimination claims",
      "Advising on family recognition and parentage",
      "Advocating for policy change",
    ],
    settings: [NONPROFIT, LEGAL_AID, FIRMS, GOV],
    aliases: [
      "Women's Rights",
      "LGBTQ Rights",
      "Gender and the Law",
      "Reproductive Rights",
      "Gender Justice",
    ],
    terms: ["gender", "women's", "womens", "women and", "lgbt", "sexuality", "reproductive"],
    sources: ["aba_crsj"],
  },
];

/** Lower-case, punctuation-free key used to look up names and aliases. */
export function normalizeAreaName(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replaceAll("&", " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\b(law|the|of)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export type AreaIndex = Map<string, string>;

/**
 * Build the lookup from normalized names and aliases to area slug. Throws when two areas
 * claim the same normalized name, so a collision is caught by tests rather than in production.
 */
export function buildAreaIndex(areas: AreaSeed[] = PRACTICE_AREAS): AreaIndex {
  const index: AreaIndex = new Map();
  for (const a of areas) {
    for (const label of [a.name, ...(a.aliases ?? [])]) {
      const key = normalizeAreaName(label);
      if (!key) continue;
      const prev = index.get(key);
      if (prev && prev !== a.slug)
        throw new Error(`Alias "${label}" is claimed by both ${prev} and ${a.slug}`);
      index.set(key, a.slug);
    }
  }
  return index;
}

let cachedIndex: AreaIndex | null = null;

/** Resolve a free-text area name or alias to a catalog slug, or null when unknown. */
export function resolveArea(input: string): string | null {
  cachedIndex ??= buildAreaIndex();
  return cachedIndex.get(normalizeAreaName(input)) ?? null;
}

/** Problems with one area's parent and related links. */
function linkProblems(a: AreaSeed, areas: AreaSeed[], slugs: ReadonlySet<string>): string[] {
  const problems: string[] = [];
  if (a.parent) {
    const p = areas.find((x) => x.slug === a.parent);
    if (!p) problems.push(`${a.slug} has unknown parent ${a.parent}`);
    else if (p.parent) problems.push(`${a.slug} is nested more than one level deep`);
  }
  for (const r of a.related ?? []) {
    if (!slugs.has(r)) problems.push(`${a.slug} relates to unknown area ${r}`);
    if (r === a.slug) problems.push(`${a.slug} relates to itself`);
  }
  return problems;
}

/** Structural checks on the catalog. Returns human-readable problems (empty when valid). */
export function validateCatalog(areas: AreaSeed[] = PRACTICE_AREAS): string[] {
  const problems: string[] = [];
  const slugs = new Set<string>();
  for (const a of areas) {
    if (slugs.has(a.slug)) problems.push(`Duplicate slug ${a.slug}`);
    slugs.add(a.slug);
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(a.slug)) problems.push(`Bad slug ${a.slug}`);
    if (!a.sources.length) problems.push(`${a.slug} has no source`);
    if (a.short.length > 120) problems.push(`${a.slug} short description is too long`);
  }
  for (const a of areas) problems.push(...linkProblems(a, areas, slugs));
  try {
    buildAreaIndex(areas);
  } catch (err) {
    problems.push(err instanceof Error ? err.message : String(err));
  }
  return problems;
}
