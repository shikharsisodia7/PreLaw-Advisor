import { attorney } from "../builders";
import type { CareerSeed } from "../types";

/** Business and commercial roles. All are law practice, so all use `attorney()`. */
export const BUSINESS_CAREERS: CareerSeed[] = [
  attorney({
    slug: "corporate-associate",
    organizations: [
      {
        name: "Society for Corporate Governance",
        url: "https://www.societycorpgov.org/home",
        focus:
          "Corporate secretaries, in-house lawyers and governance professionals at public and private companies.",
        readOn: "2026-12-12",
        pageTitle: "Home - Society for Corporate Governance",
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
    title: "Corporate associate",
    family: "business",
    aliases: [
      "Corporate lawyer",
      "Transactional associate",
      "Business lawyer",
      "Corporate attorney",
    ],
    short:
      "A junior lawyer at a firm who documents deals and advises companies on how they are run.",
    overview:
      "Corporate associates work on the legal side of company life: forming entities, raising money, buying and selling businesses and keeping boards on the right side of their duties. Most of the work happens in documents and negotiations rather than in court, and junior lawyers learn by running checklists, drafting and reviewing under partners' supervision.",
    responsibilities: [
      "Drafting and marking up agreements, resolutions and closing documents",
      "Running due diligence and summarizing what it finds",
      "Keeping deal checklists and coordinating signatures and filings",
      "Researching corporate law questions for senior lawyers",
    ],
    exampleDay:
      "The morning goes to a call with opposing counsel on the open points in a stock purchase agreement, followed by updating the draft. After lunch the associate reviews customer contracts in a data room for change-of-control clauses and writes a short memo. The evening is spent preparing signature pages for a financing that closes the next day.",
    employers: [
      "Large and mid-size law firms",
      "Boutique transactional firms",
      "Companies that later hire associates in-house",
    ],
    industries: ["Professional services", "Finance", "Technology"],
    lawCourses: [
      "Business Associations",
      "Contracts",
      "Securities Regulation",
      "Mergers and Acquisitions",
      "Corporate Finance",
      "Federal Income Tax",
    ],
    clinics: ["Entrepreneurship or small business clinic", "Community economic development clinic"],
    internships: [
      "Summer associate position at a law firm",
      "In-house legal internship at a company",
    ],
    skills: [
      "Precise drafting",
      "Attention to detail",
      "Project management across many parties",
      "Commercial judgment",
    ],
    progression: [
      "Junior associate",
      "Mid-level and senior associate",
      "Counsel or partner, or a move in-house",
    ],
    settings: ["large_firm", "small_mid_firm", "in_house"],
    related: ["mergers-acquisitions-attorney", "securities-attorney", "in-house-counsel"],
    areas: ["business-corporate-law", "commercial-law", "mergers-acquisitions"],
  }),
  attorney({
    slug: "mergers-acquisitions-attorney",
    organizations: [
      {
        name: "Association for Corporate Growth (ACG)",
        url: "https://www.acg.org/",
        focus:
          "Dealmakers in middle-market mergers and acquisitions, including the lawyers who advise them.",
        readOn: "2026-12-12",
        pageTitle: "ACG Global | Association for Corporate Growth",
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
    title: "Mergers and acquisitions attorney",
    family: "business",
    aliases: ["M&A lawyer", "M&A attorney", "Deal lawyer"],
    short: "Structures, negotiates and closes the purchase and sale of companies and their assets.",
    overview:
      "M&A lawyers represent buyers, sellers and boards when a business changes hands. They help decide how a deal is structured, negotiate the purchase agreement, coordinate specialists in tax, employment, antitrust and intellectual property, and steer the transaction to closing.",
    responsibilities: [
      "Negotiating purchase agreements and ancillary documents",
      "Leading due diligence and allocating risk through contract terms",
      "Coordinating regulatory filings and approvals with specialist colleagues",
      "Advising boards on process and their duties during a sale",
    ],
    exampleDay:
      "A senior M&A lawyer starts with a board call about a bid the client received overnight. Midday is spent negotiating indemnity terms with the other side, then reviewing an antitrust colleague's analysis of the filing timeline. Late in the day the lawyer walks a junior associate through comments on the disclosure schedules.",
    employers: [
      "Large law firms",
      "Mid-size firms with transactional practices",
      "In-house corporate development teams",
    ],
    industries: ["Finance", "Technology", "Health care", "Manufacturing"],
    lawCourses: [
      "Mergers and Acquisitions",
      "Business Associations",
      "Corporate Finance",
      "Antitrust",
      "Contract Drafting",
    ],
    clinics: ["Transactional or entrepreneurship clinic"],
    internships: [
      "Summer associate position in a firm's corporate group",
      "Corporate development internship",
    ],
    skills: ["Negotiation", "Risk allocation", "Drafting", "Coordinating large teams"],
    progression: [
      "Corporate associate",
      "Senior associate on M&A deals",
      "Partner or general counsel",
    ],
    settings: ["large_firm", "small_mid_firm", "in_house"],
    related: ["corporate-associate", "antitrust-attorney", "venture-private-equity-counsel"],
    areas: ["mergers-acquisitions", "business-corporate-law"],
  }),
  attorney({
    slug: "securities-attorney",
    organizations: [
      {
        name: "Society for Corporate Governance",
        url: "https://www.societycorpgov.org/home",
        focus:
          "Corporate secretaries, in-house lawyers and governance professionals at public and private companies.",
        readOn: "2026-12-12",
        pageTitle: "Home - Society for Corporate Governance",
      },
    ],
    title: "Securities attorney",
    family: "business",
    aliases: ["Capital markets lawyer", "Securities lawyer", "Securities regulation attorney"],
    short: "Advises on raising money from investors and on the disclosure rules that follow.",
    overview:
      "Securities lawyers help companies sell stock and bonds, prepare the public disclosures securities laws require, and respond when regulators ask questions. Some work on offerings and ongoing reporting; others defend or bring enforcement actions and investor suits.",
    responsibilities: [
      "Preparing registration statements and periodic disclosure documents",
      "Advising on exemptions for private offerings",
      "Counselling companies on insider trading and disclosure policies",
      "Responding to regulator inquiries and enforcement matters",
    ],
    exampleDay:
      "The day begins with comments on a draft quarterly report from a public company client. Later the lawyer joins a drafting session for a bond offering, then answers a question from an in-house team about whether an executive's planned stock sale raises disclosure issues.",
    employers: ["Large law firms", "Public companies", "Securities regulators", "Investment banks"],
    industries: ["Finance", "Technology", "Energy"],
    lawCourses: [
      "Securities Regulation",
      "Business Associations",
      "Corporate Finance",
      "Accounting for Lawyers",
    ],
    clinics: ["Investor protection or securities arbitration clinic"],
    internships: [
      "Summer associate position in a capital markets group",
      "Legal internship at a securities regulator",
    ],
    skills: ["Close reading of rules", "Clear disclosure writing", "Judgment under deadlines"],
    progression: [
      "Associate",
      "Senior associate or regulator staff attorney",
      "Partner or in-house securities counsel",
    ],
    settings: ["large_firm", "in_house", "government"],
    related: ["corporate-associate", "banking-finance-attorney", "white-collar-attorney"],
    areas: ["securities-capital-markets", "business-corporate-law"],
  }),
  attorney({
    slug: "banking-finance-attorney",
    organizations: [
      {
        name: "American College of Consumer Financial Services Lawyers",
        url: "https://accfsl.org/",
        focus:
          "Lawyers, regulators and academics in consumer financial services law; membership is by election.",
        readOn: "2026-12-12",
        pageTitle: "American College of Consumer Financial Services Lawyers - ACCFSL",
      },
    ],
    title: "Banking and finance attorney",
    family: "business",
    aliases: ["Finance lawyer", "Banking lawyer", "Lending attorney"],
    short: "Documents loans and financings and advises banks on the rules that govern them.",
    overview:
      "Finance lawyers represent lenders and borrowers in loans, project finance and structured transactions. Banking regulatory lawyers advise financial institutions on licensing, capital and consumer rules. Both spend most of their time drafting and negotiating rather than litigating.",
    responsibilities: [
      "Negotiating credit agreements and security documents",
      "Reviewing collateral and perfection of security interests",
      "Advising banks on regulatory requirements",
      "Coordinating closings with multiple lenders",
    ],
    exampleDay:
      "A finance associate reviews a borrower's comments on a credit agreement, checks that lien filings are in order for a pending closing and joins a call with a bank's in-house team about a regulatory question raised by a new product.",
    employers: ["Law firms", "Banks and credit institutions", "Financial regulators"],
    industries: ["Finance", "Real estate", "Energy"],
    lawCourses: [
      "Banking Regulation",
      "Secured Transactions",
      "Contracts",
      "Bankruptcy",
      "Corporate Finance",
    ],
    clinics: ["Community economic development clinic", "Consumer law clinic"],
    internships: [
      "Summer associate position in a finance group",
      "Legal internship with a banking regulator",
    ],
    skills: ["Drafting", "Understanding financial structures", "Organization"],
    progression: ["Associate", "Senior associate", "Partner, bank in-house counsel or regulator"],
    settings: ["large_firm", "in_house", "government"],
    related: [
      "fintech-regulatory-counsel",
      "bankruptcy-restructuring-attorney",
      "securities-attorney",
    ],
    areas: ["banking-financial-services", "commercial-law"],
  }),
  attorney({
    slug: "venture-private-equity-counsel",
    organizations: [
      {
        name: "National Venture Capital Association (NVCA)",
        url: "https://nvca.org/",
        focus:
          "Venture capital firms and the lawyers and advisers who work with them; publishes model deal documents.",
        readOn: "2026-12-12",
        pageTitle: "National Venture Capital Association - NVCA",
      },
      {
        name: "Association for Corporate Growth (ACG)",
        url: "https://www.acg.org/",
        focus:
          "Dealmakers in middle-market mergers and acquisitions, including the lawyers who advise them.",
        readOn: "2026-12-12",
        pageTitle: "ACG Global | Association for Corporate Growth",
      },
    ],
    title: "Venture capital and private equity counsel",
    family: "business",
    aliases: [
      "VC lawyer",
      "Private equity lawyer",
      "Fund formation attorney",
      "Emerging companies lawyer",
    ],
    short: "Represents investment funds, the companies they back and founders raising money.",
    overview:
      "These lawyers form investment funds, negotiate investments in startups and buyouts of established companies, and advise portfolio companies as they grow. Startup-focused lawyers often represent founders from incorporation through later financing rounds.",
    responsibilities: [
      "Forming funds and negotiating terms with their investors",
      "Documenting venture financings and buyouts",
      "Advising startups on equity, governance and early contracts",
      "Supporting portfolio company sales and exits",
    ],
    exampleDay:
      "The lawyer reviews a term sheet with a founder in the morning and explains the trade-offs in each provision. In the afternoon she negotiates side letters for a fund that is closing, then answers a portfolio company's question about issuing stock options.",
    employers: [
      "Law firms with emerging company and fund practices",
      "Venture and private equity funds",
      "Startups",
    ],
    industries: ["Finance", "Technology", "Life sciences"],
    lawCourses: [
      "Venture Capital Law",
      "Business Associations",
      "Securities Regulation",
      "Partnership Taxation",
    ],
    clinics: ["Entrepreneurship or startup clinic"],
    internships: [
      "Summer associate position in an emerging companies group",
      "Internship at a venture fund or accelerator",
    ],
    skills: ["Negotiation", "Explaining terms to non-lawyers", "Financial literacy"],
    progression: [
      "Corporate associate",
      "Senior associate in funds or emerging companies",
      "Partner or fund general counsel",
    ],
    settings: ["large_firm", "small_mid_firm", "in_house"],
    related: ["mergers-acquisitions-attorney", "corporate-associate", "securities-attorney"],
    areas: ["venture-startup-law", "private-equity-funds", "business-corporate-law"],
  }),
  attorney({
    slug: "commercial-litigator",
    organizations: [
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
      {
        name: "Federal Bar Association (FBA)",
        url: "https://www.fedbar.org/",
        focus:
          "Lawyers and judges who practise in or before the federal courts and federal agencies.",
        readOn: "2026-12-12",
        pageTitle: "Federal Bar Association – Serving the Federal Legal Community",
      },
    ],
    title: "Commercial litigator",
    family: "business",
    aliases: ["Business litigator", "Commercial litigation attorney"],
    short:
      "Handles lawsuits between businesses over contracts, competition and commercial dealings.",
    overview:
      "Commercial litigators represent companies when business relationships break down. They investigate disputes, manage discovery, argue motions and, when a case does not settle, try it before a judge, jury or arbitrator.",
    responsibilities: [
      "Assessing claims and defenses at the start of a dispute",
      "Managing document discovery and depositions",
      "Writing motions and briefs",
      "Preparing witnesses and presenting cases at hearings and trial",
    ],
    exampleDay:
      "The morning is spent preparing a witness for a deposition about a supply contract dispute. After lunch the litigator edits a summary judgment brief and calls the client to discuss a settlement offer.",
    employers: [
      "Large and mid-size law firms",
      "Litigation boutiques",
      "Corporate legal departments",
    ],
    industries: ["Professional services", "Manufacturing", "Technology", "Finance"],
    lawCourses: [
      "Civil Procedure",
      "Evidence",
      "Contracts",
      "Pretrial Litigation",
      "Trial Advocacy",
    ],
    clinics: ["Civil litigation clinic", "Externship with a court"],
    internships: ["Summer associate position in a litigation group", "Judicial internship"],
    skills: ["Persuasive writing", "Oral advocacy", "Fact investigation", "Strategy"],
    progression: [
      "Litigation associate",
      "Senior associate",
      "Partner or in-house litigation counsel",
    ],
    settings: ["large_firm", "small_mid_firm", "in_house"],
    related: ["trial-attorney", "appellate-attorney", "antitrust-attorney"],
    areas: ["litigation", "commercial-law"],
  }),
  attorney({
    slug: "antitrust-attorney",
    title: "Antitrust attorney",
    family: "business",
    aliases: ["Competition lawyer", "Antitrust lawyer"],
    short:
      "Advises on competition rules for mergers and business conduct, and litigates violations.",
    overview:
      "Antitrust lawyers apply the laws that protect competition. They seek merger clearance from enforcement agencies, counsel companies on pricing and distribution practices, and handle government investigations and private suits.",
    responsibilities: [
      "Preparing merger notifications and responding to agency requests",
      "Counselling on pricing, distribution and dealings with competitors",
      "Defending government investigations",
      "Litigating private antitrust claims",
    ],
    exampleDay:
      "An antitrust lawyer reviews a client's internal documents to prepare for a merger review meeting with an enforcement agency, then works with an economist on market definition and spends the evening on a brief in a private case.",
    employers: [
      "Law firms",
      "Federal and state antitrust enforcers",
      "Corporate legal departments",
    ],
    industries: ["Technology", "Health care", "Retail", "Manufacturing"],
    lawCourses: [
      "Antitrust",
      "Economics for Lawyers",
      "Administrative Law",
      "Mergers and Acquisitions",
    ],
    clinics: ["Regulatory or administrative law clinic"],
    internships: [
      "Summer associate position in an antitrust group",
      "Legal internship with a competition enforcer",
    ],
    skills: ["Economic reasoning", "Writing", "Investigation management"],
    progression: [
      "Associate or agency trial attorney",
      "Senior associate",
      "Partner, agency leadership or in-house counsel",
    ],
    settings: ["large_firm", "government", "in_house"],
    related: ["mergers-acquisitions-attorney", "commercial-litigator", "federal-agency-attorney"],
    areas: ["antitrust-competition-law"],
  }),
  attorney({
    slug: "bankruptcy-restructuring-attorney",
    organizations: [
      {
        name: "American Bankruptcy Institute (ABI)",
        url: "https://www.abi.org/",
        focus:
          "Bankruptcy and insolvency professionals: lawyers, judges, accountants, lenders and turnaround advisers.",
        readOn: "2026-12-12",
        pageTitle: "American Bankruptcy Institute | ABI",
      },
      {
        name: "Turnaround Management Association (TMA)",
        url: "https://www.turnaround.org/",
        focus:
          "Restructuring professionals, including lawyers, advisers and lenders who work with distressed companies.",
        readOn: "2026-12-12",
        pageTitle: "Homepage - TMA",
      },
    ],
    title: "Bankruptcy and restructuring attorney",
    family: "business",
    aliases: [
      "Bankruptcy lawyer",
      "Restructuring lawyer",
      "Insolvency attorney",
      "Creditors' rights attorney",
    ],
    short:
      "Represents debtors, creditors and trustees when a business or person cannot pay its debts.",
    overview:
      "Restructuring lawyers help financially distressed companies reorganize or wind down, and represent the lenders, suppliers and committees with claims against them. Consumer bankruptcy lawyers help individuals through the same system. The work mixes negotiation, transactions and fast-moving court proceedings.",
    responsibilities: [
      "Preparing bankruptcy filings and plans",
      "Negotiating with creditor groups",
      "Arguing motions in bankruptcy court",
      "Advising on distressed sales and refinancings",
    ],
    exampleDay:
      "A restructuring associate prepares first-day motions for a filing expected that week, joins a negotiation with a lender group over plan terms and drafts a response to a creditor's objection.",
    employers: ["Law firms", "Trustee offices", "Consumer bankruptcy practices"],
    industries: ["Finance", "Retail", "Energy"],
    lawCourses: [
      "Bankruptcy",
      "Secured Transactions",
      "Corporate Finance",
      "Business Associations",
    ],
    clinics: ["Bankruptcy or consumer debt clinic"],
    internships: [
      "Externship with a bankruptcy judge",
      "Summer associate position in a restructuring group",
    ],
    skills: ["Negotiation under pressure", "Financial analysis", "Courtroom advocacy"],
    progression: [
      "Associate",
      "Senior associate",
      "Partner, trustee or financial restructuring advisor",
    ],
    settings: ["large_firm", "small_mid_firm", "solo", "judiciary_clerkship"],
    related: ["banking-finance-attorney", "commercial-litigator", "corporate-associate"],
    areas: ["bankruptcy-restructuring", "commercial-law"],
  }),
  attorney({
    slug: "international-business-attorney",
    organizations: [
      {
        name: "International Bar Association (IBA)",
        url: "https://www.ibanet.org/",
        focus:
          "Lawyers, bar associations and law societies worldwide, with committees by practice area.",
        readOn: "2026-12-12",
        pageTitle: "International Bar Association | IBA",
      },
      {
        name: "American Society of International Law (ASIL)",
        url: "https://asil.org/",
        focus: "Lawyers, scholars and students who work on international law.",
        readOn: "2026-12-12",
        pageTitle: "ASIL",
      },
    ],
    title: "International business attorney",
    family: "business",
    aliases: ["Cross-border transactions lawyer", "International transactions attorney"],
    short: "Advises companies on deals, investments and disputes that cross national borders.",
    overview:
      "International business lawyers help companies invest, sell and contract across borders. They coordinate with foreign counsel, deal with conflicting legal systems and often handle international arbitration when disputes arise.",
    responsibilities: [
      "Structuring cross-border transactions and joint ventures",
      "Coordinating advice from lawyers in other countries",
      "Advising on foreign investment rules and sanctions",
      "Representing clients in international arbitration",
    ],
    exampleDay:
      "The lawyer starts early with a call to colleagues in another time zone about a joint venture, then reviews a distribution agreement governed by foreign law with local counsel's input and ends with a sanctions screening question from a client.",
    employers: [
      "International law firms",
      "Multinational companies",
      "International organizations",
    ],
    industries: ["Manufacturing", "Energy", "Technology", "Finance"],
    lawCourses: [
      "International Business Transactions",
      "Conflict of Laws",
      "International Arbitration",
      "Comparative Law",
    ],
    clinics: ["International law or transnational clinic"],
    internships: [
      "Summer associate position in an international practice",
      "Internship with an international organization",
    ],
    skills: ["Cross-cultural communication", "Foreign language ability (helpful)", "Drafting"],
    progression: [
      "Associate",
      "Senior associate or foreign office posting",
      "Partner or regional general counsel",
    ],
    settings: ["large_firm", "in_house"],
    related: ["trade-attorney", "corporate-associate", "arbitrator"],
    areas: ["international-business-trade-law", "international-law", "commercial-law"],
  }),
  attorney({
    slug: "in-house-counsel",
    organizations: [
      {
        name: "Society for Corporate Governance",
        url: "https://www.societycorpgov.org/home",
        focus:
          "Corporate secretaries, in-house lawyers and governance professionals at public and private companies.",
        readOn: "2026-12-12",
        pageTitle: "Home - Society for Corporate Governance",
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
    title: "In-house counsel",
    family: "business",
    aliases: ["Corporate counsel", "General counsel", "Legal counsel"],
    short:
      "A lawyer employed by one organization, advising it on everything from contracts to disputes.",
    overview:
      "In-house lawyers work inside a company, nonprofit or university rather than a law firm. They advise colleagues across the business, manage outside counsel and help the organization make decisions with legal risk in view. Many join after several years in a firm.",
    responsibilities: [
      "Negotiating the organization's commercial contracts",
      "Advising managers on legal risk in day-to-day decisions",
      "Selecting and supervising outside law firms",
      "Building policies and training for employees",
    ],
    exampleDay:
      "An in-house lawyer reviews a vendor contract for the procurement team, joins a product meeting to flag a privacy question, approves an outside firm's budget for a pending lawsuit and finishes with a short training on records retention.",
    employers: [
      "Companies of every size",
      "Nonprofits and universities",
      "Hospitals and health systems",
    ],
    industries: ["Technology", "Health care", "Retail", "Finance", "Education"],
    lawCourses: [
      "Business Associations",
      "Contracts",
      "Employment Law",
      "Professional Responsibility",
      "Negotiation",
    ],
    clinics: ["Transactional clinic", "In-house externship"],
    internships: ["In-house legal internship", "Summer associate position at a firm"],
    skills: [
      "Practical business judgment",
      "Breadth across legal subjects",
      "Communicating with non-lawyers",
    ],
    progression: [
      "Counsel or senior counsel",
      "Assistant or deputy general counsel",
      "General counsel",
    ],
    settings: ["in_house", "compliance"],
    related: ["corporate-associate", "compliance-officer", "legal-operations-manager"],
    areas: ["business-corporate-law", "commercial-law", "corporate-compliance"],
  }),
  attorney({
    slug: "tax-attorney",
    organizations: [
      {
        name: "American College of Tax Counsel",
        url: "https://www.actconline.org/",
        focus: "Experienced tax lawyers; membership is by nomination.",
        readOn: "2026-12-12",
        pageTitle: "American College Of Tax Counsel",
      },
      {
        name: "American College of Trust and Estate Counsel (ACTEC)",
        url: "https://www.actec.org/",
        focus:
          "Experienced lawyers in wills, trusts, estate planning and related tax law; membership is by election.",
        readOn: "2026-12-12",
        pageTitle: "ACTEC | The American College of Trust and Estate Counsel",
      },
    ],
    title: "Tax attorney",
    family: "business",
    aliases: ["Tax lawyer", "Tax counsel"],
    short:
      "Plans transactions with tax consequences in mind and resolves disputes with tax authorities.",
    overview:
      "Tax lawyers advise businesses, individuals and tax-exempt organizations on how transactions are taxed, and represent them in audits, appeals and tax court. Some work in government, writing guidance or litigating for the tax authority.",
    responsibilities: [
      "Analysing the tax effects of transactions and structures",
      "Writing tax opinions and memos",
      "Representing clients in audits and tax controversies",
      "Advising tax-exempt organizations on keeping their status",
    ],
    exampleDay:
      "A tax associate models how a proposed merger would be taxed under two structures, researches a question on the deductibility of a payment and helps prepare a response to an audit notice.",
    employers: ["Law firms", "Accounting firms", "Tax authorities", "Corporate tax departments"],
    industries: ["Finance", "Professional services", "Real estate"],
    lawCourses: [
      "Federal Income Tax",
      "Corporate Tax",
      "Partnership Tax",
      "International Tax",
      "Tax Procedure",
    ],
    clinics: ["Low-income taxpayer clinic"],
    internships: [
      "Summer associate position in a tax group",
      "Internship with a tax authority's counsel office",
    ],
    skills: ["Comfort with numbers", "Statutory interpretation", "Precise writing"],
    progression: [
      "Associate",
      "Senior associate (some earn a tax LL.M.)",
      "Partner, government tax counsel or corporate tax director",
    ],
    otherDegree:
      "Some tax lawyers complete an LL.M. in taxation after the J.D. It is optional and does not replace bar admission.",
    settings: ["large_firm", "small_mid_firm", "in_house", "government"],
    related: ["estate-planning-attorney", "corporate-associate", "mergers-acquisitions-attorney"],
    areas: ["tax-law"],
  }),
];
