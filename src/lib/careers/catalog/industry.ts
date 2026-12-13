import { attorney } from "../builders";
import type { CareerSeed } from "../types";

/** Industry-focused roles. All are law practice, so all use `attorney()`. */
export const INDUSTRY_CAREERS: CareerSeed[] = [
  attorney({
    slug: "healthcare-attorney",
    organizations: [
      {
        name: "American Health Law Association (AHLA)",
        url: "https://www.americanhealthlaw.org/",
        focus: "Lawyers and other professionals who work on health care law and regulation.",
        readOn: "2026-12-12",
        pageTitle: "AHLA - Home",
      },
    ],
    title: "Health care attorney",
    family: "industry",
    aliases: [
      "Health law attorney",
      "Healthcare lawyer",
      "Hospital counsel",
      "Health care counsel",
    ],
    short:
      "Advises hospitals, clinicians, insurers and patients on the rules that govern health care.",
    overview:
      "Health care lawyers work where medicine meets regulation: payment rules, licensing of facilities and professionals, patient privacy and the business arrangements between providers. Some advise hospitals and health systems on transactions and compliance; others represent patients, government programs or clinicians in disputes.",
    responsibilities: [
      "Advising providers on billing, referral and reimbursement rules",
      "Reviewing affiliations, acquisitions and physician arrangements",
      "Counselling on patient privacy and medical records",
      "Responding to government audits and investigations",
    ],
    exampleDay:
      "A health care lawyer reviews a proposed arrangement between a hospital and a physician group for referral concerns, then answers a question from a clinic about releasing records to a family member. In the afternoon the lawyer helps prepare a response to a payment audit.",
    employers: [
      "Law firms with health care practices",
      "Hospitals and health systems",
      "Health insurers",
      "Federal and state health agencies",
    ],
    industries: ["Health care", "Insurance", "Life sciences"],
    lawCourses: [
      "Health Law",
      "Administrative Law",
      "Health Care Fraud and Abuse",
      "Information Privacy Law",
      "Bioethics and Law",
    ],
    clinics: ["Medical-legal partnership clinic", "Health law or patient advocacy clinic"],
    internships: [
      "Legal internship in a hospital's legal department",
      "Internship with a state or federal health agency",
    ],
    skills: [
      "Navigating dense regulations",
      "Explaining legal risk to clinicians",
      "Transactional drafting",
      "Discretion with sensitive information",
    ],
    progression: [
      "Associate or agency staff attorney",
      "Senior associate or health system counsel",
      "Partner, general counsel of a health system or agency leadership",
    ],
    settings: ["large_firm", "small_mid_firm", "in_house", "government", "compliance"],
    related: ["fda-regulatory-attorney", "compliance-officer", "privacy-counsel"],
    areas: ["health-law", "administrative-regulatory-law", "corporate-compliance"],
  }),
  attorney({
    slug: "fda-regulatory-attorney",
    organizations: [
      {
        name: "Regulatory Affairs Professionals Society (RAPS)",
        url: "https://www.raps.org/",
        focus:
          "Regulatory professionals in health products such as drugs, medical devices and biologics.",
        readOn: "2026-12-12",
        pageTitle: "Homepage | RAPS",
      },
      {
        name: "American Health Law Association (AHLA)",
        url: "https://www.americanhealthlaw.org/",
        focus: "Lawyers and other professionals who work on health care law and regulation.",
        readOn: "2026-12-12",
        pageTitle: "AHLA - Home",
      },
    ],
    title: "Pharmaceutical and FDA regulatory attorney",
    family: "industry",
    aliases: [
      "FDA lawyer",
      "Food and drug attorney",
      "Life sciences regulatory counsel",
      "Pharmaceutical lawyer",
      "Medical device attorney",
    ],
    short:
      "Guides drugs, medical devices, food and cosmetics through the rules on testing, approval and marketing.",
    overview:
      "Food and drug lawyers advise companies that make medicines, devices, foods and similar products on how those products are tested, approved, labeled and promoted. They work closely with scientists and regulatory affairs teams, and some represent clients in enforcement matters or product liability suits.",
    responsibilities: [
      "Advising on clinical trial and product approval pathways",
      "Reviewing labeling and promotional materials",
      "Counselling on manufacturing and safety reporting obligations",
      "Handling warning letters, recalls and enforcement matters",
    ],
    exampleDay:
      "The lawyer starts by reviewing a draft advertising campaign for claims that go beyond a product's approved labeling. Midday brings a call with a regulatory affairs team about a submission strategy, and the afternoon goes to drafting a response to an agency inspection finding.",
    employers: [
      "Law firms with food and drug practices",
      "Pharmaceutical, biotechnology and device companies",
      "Food and consumer product companies",
      "Federal health and food regulators",
    ],
    industries: ["Life sciences", "Health care", "Food and consumer products"],
    lawCourses: [
      "Food and Drug Law",
      "Administrative Law",
      "Health Law",
      "Patent Law",
      "Products Liability",
    ],
    clinics: ["Health law or regulatory clinic"],
    internships: [
      "Legal internship at a federal food or drug regulator",
      "In-house internship at a life sciences company",
    ],
    skills: [
      "Comfort with scientific material",
      "Statutory and regulatory interpretation",
      "Careful review of marketing language",
    ],
    progression: [
      "Associate or agency attorney",
      "Senior associate or in-house regulatory counsel",
      "Partner or head of regulatory law at a company",
    ],
    settings: ["large_firm", "in_house", "government", "compliance"],
    related: ["regulatory-affairs-specialist", "healthcare-attorney", "patent-attorney"],
    areas: ["bioethics-life-sciences-law", "health-law", "administrative-regulatory-law"],
  }),
  attorney({
    slug: "environmental-attorney",
    organizations: [
      {
        name: "American College of Environmental Lawyers (ACOEL)",
        url: "https://acoel.org/",
        focus: "Experienced environmental lawyers; membership is by election.",
        readOn: "2026-12-12",
        pageTitle: "The American College of Environmental Lawyers (ACOEL)",
      },
      {
        name: "Environmental Law Institute (ELI)",
        url: "https://www.eli.org/",
        focus:
          "Environmental lawyers, scientists and policy professionals; a research institute with members.",
        readOn: "2026-12-12",
        pageTitle: "ELI Home | Environmental Law Institute",
      },
    ],
    title: "Environmental attorney",
    family: "industry",
    aliases: ["Environmental lawyer", "Environmental counsel", "Natural resources attorney"],
    short:
      "Works on pollution, cleanup, conservation and land use for companies, agencies or advocacy groups.",
    overview:
      "Environmental lawyers apply the statutes that limit pollution, govern contaminated land and protect natural resources. Depending on the employer, they help businesses obtain permits and stay in compliance, enforce the law for government, or bring cases on behalf of communities and conservation organizations.",
    responsibilities: [
      "Advising on permits and environmental compliance",
      "Reviewing environmental risk in property and business deals",
      "Litigating enforcement actions and citizen suits",
      "Commenting on proposed regulations",
    ],
    exampleDay:
      "An environmental lawyer reviews a site assessment for contamination ahead of a property sale, then joins a call with an agency about a permit condition. Late in the day the lawyer edits comments on a proposed air quality rule.",
    employers: [
      "Law firms with environmental practices",
      "Federal, state and local environmental agencies",
      "Environmental and conservation nonprofits",
      "Companies with manufacturing or energy operations",
    ],
    industries: ["Energy", "Manufacturing", "Real estate", "Government"],
    lawCourses: [
      "Environmental Law",
      "Administrative Law",
      "Natural Resources Law",
      "Climate Change Law",
      "Land Use Law",
    ],
    clinics: ["Environmental law clinic", "Environmental justice or community lawyering clinic"],
    internships: [
      "Legal internship with an environmental agency",
      "Summer position with an environmental nonprofit",
    ],
    skills: [
      "Reading technical and scientific reports",
      "Regulatory analysis",
      "Persuasive writing",
      "Working with experts",
    ],
    progression: [
      "Associate, agency attorney or nonprofit staff attorney",
      "Senior attorney or counsel",
      "Partner, agency leadership or nonprofit legal director",
    ],
    settings: ["large_firm", "small_mid_firm", "government", "public_interest", "in_house"],
    related: ["energy-attorney", "agricultural-food-attorney", "federal-agency-attorney"],
    areas: ["environmental-law", "natural-resources-law", "climate-law"],
  }),
  attorney({
    slug: "energy-attorney",
    organizations: [
      {
        name: "Energy Bar Association (EBA)",
        url: "https://www.eba-net.org/",
        focus: "Lawyers and professionals who work on energy regulation, markets and projects.",
        readOn: "2026-12-12",
        pageTitle: "The Energy Bar Association - EBA",
      },
    ],
    title: "Energy attorney",
    family: "industry",
    aliases: [
      "Energy lawyer",
      "Utilities attorney",
      "Renewable energy lawyer",
      "Energy regulatory counsel",
    ],
    short:
      "Advises on producing, transmitting and selling energy, and on the regulators that oversee it.",
    overview:
      "Energy lawyers work on power plants, pipelines, transmission lines and renewable projects, and on the rates and rules set by utility regulators. Some focus on project development and financing; others appear before regulatory commissions or handle disputes over energy supply.",
    responsibilities: [
      "Documenting energy project development and power purchase agreements",
      "Representing clients before utility and energy regulators",
      "Advising on siting, permitting and interconnection",
      "Negotiating supply and offtake contracts",
    ],
    exampleDay:
      "The day starts with comments on a power purchase agreement for a solar project. After lunch the lawyer prepares testimony for a rate proceeding before a state utility commission, then reviews permitting milestones with a developer client.",
    employers: [
      "Law firms with energy practices",
      "Utilities and energy developers",
      "Federal and state energy regulators",
      "Energy trading and infrastructure companies",
    ],
    industries: ["Energy", "Infrastructure", "Finance"],
    lawCourses: [
      "Energy Law",
      "Administrative Law",
      "Environmental Law",
      "Public Utility Regulation",
      "Project Finance",
    ],
    clinics: ["Environmental or energy law clinic"],
    internships: [
      "Legal internship with a utility regulatory commission",
      "Summer associate position in an energy group",
    ],
    skills: ["Regulatory advocacy", "Contract drafting", "Understanding technical systems"],
    progression: [
      "Associate or commission staff attorney",
      "Senior associate or utility counsel",
      "Partner, general counsel of an energy company or regulator",
    ],
    settings: ["large_firm", "small_mid_firm", "in_house", "government"],
    related: ["environmental-attorney", "banking-finance-attorney", "construction-attorney"],
    areas: ["energy-law", "administrative-regulatory-law", "environmental-law"],
  }),
  attorney({
    slug: "real-estate-attorney",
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
    title: "Real estate attorney",
    family: "industry",
    aliases: [
      "Real estate lawyer",
      "Property attorney",
      "Real property lawyer",
      "Land use attorney",
    ],
    short: "Handles the purchase, financing, leasing and development of land and buildings.",
    overview:
      "Real estate lawyers represent buyers, sellers, landlords, tenants, lenders and developers. They negotiate purchase agreements and leases, review title and surveys, document financing and guide projects through zoning and land use approvals.",
    responsibilities: [
      "Negotiating purchase and sale agreements and leases",
      "Reviewing title, surveys and zoning matters",
      "Documenting real estate financing",
      "Representing developers in land use approvals",
    ],
    exampleDay:
      "A real estate associate reviews a title commitment and flags exceptions for a client's acquisition, marks up a commercial lease and prepares a closing checklist. In the evening the lawyer attends a planning commission hearing on a development project.",
    employers: [
      "Law firms of every size",
      "Real estate developers and investment firms",
      "Lenders and title companies",
      "Local government land use offices",
    ],
    industries: ["Real estate", "Finance", "Construction"],
    lawCourses: [
      "Property",
      "Real Estate Transactions",
      "Land Use Law",
      "Real Estate Finance",
      "Secured Transactions",
    ],
    clinics: [
      "Community economic development clinic",
      "Housing or real estate transactions clinic",
    ],
    internships: [
      "Summer associate position in a real estate group",
      "Legal internship with a city planning or housing agency",
    ],
    skills: ["Attention to detail", "Negotiation", "Organizing complex closings"],
    progression: [
      "Associate",
      "Senior associate or in-house real estate counsel",
      "Partner or general counsel of a real estate company",
    ],
    settings: ["large_firm", "small_mid_firm", "solo", "in_house", "government"],
    related: ["construction-attorney", "title-examiner", "housing-attorney"],
    areas: ["real-estate-law", "land-use-zoning"],
  }),
  attorney({
    slug: "construction-attorney",
    title: "Construction attorney",
    family: "industry",
    aliases: [
      "Construction lawyer",
      "Construction litigation attorney",
      "Construction contracts counsel",
    ],
    short:
      "Drafts building contracts and resolves disputes among owners, contractors, designers and suppliers.",
    overview:
      "Construction lawyers work on the contracts that govern building projects and on the disputes that arise when projects run late, over budget or into defects. They represent owners, contractors, subcontractors, designers and sureties, often resolving cases through mediation or arbitration.",
    responsibilities: [
      "Drafting and negotiating design and construction contracts",
      "Advising on payment, delay and change-order claims",
      "Handling mechanics' liens and surety bond claims",
      "Representing clients in construction arbitration and litigation",
    ],
    exampleDay:
      "The lawyer reviews a contractor's delay claim and the project schedule with a consultant, then negotiates contract terms for a new hospital building. The afternoon goes to preparing for an arbitration hearing over defective work.",
    employers: [
      "Law firms with construction practices",
      "General contractors and engineering firms",
      "Public agencies that build infrastructure",
      "Surety and insurance companies",
    ],
    industries: ["Construction", "Real estate", "Infrastructure"],
    lawCourses: [
      "Construction Law",
      "Contracts",
      "Arbitration",
      "Government Contracts",
      "Remedies",
    ],
    clinics: ["Transactional clinic", "Mediation or dispute resolution clinic"],
    internships: [
      "Summer associate position in a construction group",
      "Legal internship with a public works or transportation agency",
    ],
    skills: ["Reading plans and schedules", "Contract drafting", "Dispute resolution"],
    progression: [
      "Associate",
      "Senior associate or in-house counsel at a contractor",
      "Partner or general counsel",
    ],
    settings: ["large_firm", "small_mid_firm", "in_house", "government"],
    related: ["real-estate-attorney", "arbitrator", "insurance-attorney"],
    areas: ["construction-law", "real-estate-law", "alternative-dispute-resolution"],
  }),
  attorney({
    slug: "sports-attorney",
    organizations: [
      {
        name: "Sports Lawyers Association",
        url: "https://www.sportslaw.org/",
        focus:
          "Lawyers and professionals who work on legal matters in professional and amateur sports.",
        readOn: "2026-12-12",
        pageTitle: "Home | The Sports Lawyers Association",
      },
      {
        name: "Black Entertainment and Sports Lawyers Association (BESLA)",
        url: "https://besla.org/",
        focus: "Lawyers and professionals in entertainment, sports and related business.",
        readOn: "2026-12-12",
        pageTitle:
          "BESLA – Black Entertainment and Sports Lawyers Association – 45 years as the legal vanguard of entertainment, sports, and business",
      },
    ],
    title: "Sports attorney",
    family: "industry",
    aliases: ["Sports lawyer", "Sports agent attorney", "Athletics counsel"],
    short:
      "Represents athletes, teams, leagues and athletic programs in contracts, rights and disputes.",
    overview:
      "Sports lawyers draw on contract, labor, intellectual property and dispute resolution law in an athletic setting. They negotiate player and sponsorship agreements, advise teams and leagues on governance and media rights, and counsel schools on athletics rules.",
    responsibilities: [
      "Negotiating player, coaching and endorsement contracts",
      "Advising teams and leagues on governance and media rights",
      "Counselling athletic programs on eligibility and compliance",
      "Handling grievances, arbitration and disciplinary matters",
    ],
    exampleDay:
      "A sports lawyer reviews a sponsorship agreement for an athlete client, joins a call about licensing a team's name and logo for merchandise and prepares a memo on a league disciplinary procedure.",
    employers: [
      "Law firms with sports practices",
      "Professional teams and leagues",
      "College and university athletic departments",
      "Athlete representation agencies",
    ],
    industries: ["Sports", "Media and entertainment", "Education"],
    lawCourses: ["Sports Law", "Labor Law", "Contracts", "Trademark Law", "Arbitration"],
    clinics: ["Entertainment, arts or sports law clinic", "Transactional clinic"],
    internships: [
      "Legal internship with a team, league or athletic department",
      "Summer associate position at a firm with a sports practice",
    ],
    skills: [
      "Negotiation",
      "Relationship building",
      "Contract drafting",
      "Knowledge of league rules",
    ],
    progression: [
      "Associate at a firm or junior counsel",
      "Senior associate or team counsel",
      "Partner, league or team general counsel, or athlete representative",
    ],
    settings: ["small_mid_firm", "large_firm", "in_house"],
    related: [
      "entertainment-attorney",
      "employment-labor-attorney",
      "trademark-copyright-attorney",
    ],
    areas: ["sports-law", "labor-law", "trademark-law"],
  }),
  attorney({
    slug: "entertainment-attorney",
    organizations: [
      {
        name: "Black Entertainment and Sports Lawyers Association (BESLA)",
        url: "https://besla.org/",
        focus: "Lawyers and professionals in entertainment, sports and related business.",
        readOn: "2026-12-12",
        pageTitle:
          "BESLA – Black Entertainment and Sports Lawyers Association – 45 years as the legal vanguard of entertainment, sports, and business",
      },
      {
        name: "The Copyright Society",
        url: "https://copyrightsociety.org/",
        focus: "Lawyers, scholars and professionals who work with copyright.",
        readOn: "2026-12-12",
        pageTitle: "Home | The Copyright Society - The Copyright Society",
      },
    ],
    title: "Entertainment attorney",
    family: "industry",
    aliases: [
      "Entertainment lawyer",
      "Music lawyer",
      "Film and television attorney",
      "Arts lawyer",
    ],
    short:
      "Negotiates deals and protects rights for creators and companies in film, music, games and the arts.",
    overview:
      "Entertainment lawyers represent artists, producers, studios, labels and platforms. They negotiate talent, production, distribution and licensing agreements, clear rights in creative works and handle disputes over ownership and royalties.",
    responsibilities: [
      "Negotiating talent, production and distribution agreements",
      "Clearing rights to music, footage and other content",
      "Advising on copyright, trademark and rights of publicity",
      "Resolving royalty and ownership disputes",
    ],
    exampleDay:
      "The lawyer starts with a call about a recording agreement for a musician client, then reviews clearance issues on a documentary's archival footage and finishes by marking up a license for a video game soundtrack.",
    employers: [
      "Entertainment law firms and boutiques",
      "Studios, labels and production companies",
      "Streaming and digital media companies",
      "Talent agencies and management companies",
    ],
    industries: ["Media and entertainment", "Technology"],
    lawCourses: ["Entertainment Law", "Copyright Law", "Trademark Law", "Contracts", "Media Law"],
    clinics: ["Entertainment, arts or intellectual property clinic"],
    internships: [
      "Legal internship at a studio, label or production company",
      "Clerkship at an entertainment law boutique",
    ],
    skills: ["Negotiation", "Rights analysis", "Client relationships", "Drafting"],
    progression: [
      "Associate or junior business affairs attorney",
      "Senior associate or business affairs executive",
      "Partner or head of legal and business affairs",
    ],
    settings: ["small_mid_firm", "large_firm", "in_house", "solo"],
    related: ["media-attorney", "trademark-copyright-attorney", "sports-attorney"],
    areas: ["entertainment-law", "copyright-law", "intellectual-property"],
  }),
  attorney({
    slug: "media-attorney",
    organizations: [
      {
        name: "Media Law Resource Center (MLRC)",
        url: "https://medialaw.org/",
        focus:
          "Media organizations and the lawyers who defend them on speech, press and newsgathering issues.",
        readOn: "2026-12-12",
        pageTitle: "Home - Media Law Resource Center",
      },
    ],
    title: "Media and First Amendment attorney",
    family: "industry",
    aliases: ["Media lawyer", "First Amendment lawyer", "Press attorney", "Publishing counsel"],
    short:
      "Advises publishers, broadcasters and platforms on defamation, privacy, access and free expression.",
    overview:
      "Media lawyers protect the ability to gather and publish information. They review stories and broadcasts before release, defend defamation and privacy claims, seek access to public records and court proceedings, and advise platforms on content questions.",
    responsibilities: [
      "Reviewing articles, books and broadcasts before publication",
      "Defending defamation, privacy and related claims",
      "Seeking access to public records and court proceedings",
      "Advising on newsgathering and reporter protections",
    ],
    exampleDay:
      "A media lawyer reads an investigative story late in the morning and suggests changes to reduce legal risk before publication. After lunch the lawyer drafts a motion to unseal court records for a news organization and answers a reporter's question about recording a public meeting.",
    employers: [
      "Law firms with media practices",
      "News organizations and publishers",
      "Broadcast and digital media companies",
      "Free expression and press freedom nonprofits",
    ],
    industries: ["Media and publishing", "Technology"],
    lawCourses: [
      "First Amendment Law",
      "Media Law",
      "Torts",
      "Information Privacy Law",
      "Communications Law",
    ],
    clinics: ["First Amendment or media law clinic", "Open government clinic"],
    internships: [
      "Legal internship at a news organization",
      "Summer position with a press freedom organization",
    ],
    skills: ["Fast, careful judgment", "Constitutional analysis", "Clear writing"],
    progression: [
      "Associate or fellow",
      "Senior associate or newsroom counsel",
      "Partner or general counsel of a media company",
    ],
    settings: ["large_firm", "small_mid_firm", "in_house", "public_interest"],
    related: ["entertainment-attorney", "telecommunications-attorney", "civil-rights-attorney"],
    areas: ["media-communications-law", "constitutional-law", "entertainment-law"],
  }),
  attorney({
    slug: "aviation-space-attorney",
    organizations: [
      {
        name: "Lawyer-Pilots Bar Association",
        url: "https://lawyer-pilots.org/",
        focus: "Lawyers with ties to aviation, many of them pilots, who work on aviation law.",
        readOn: "2026-12-12",
        pageTitle: "Lawyer-Pilots Bar Association",
      },
      {
        name: "International Institute of Space Law (IISL)",
        url: "https://iisl.space/",
        focus: "Lawyers and scholars who work on the law of outer space.",
        readOn: "2026-12-12",
        pageTitle: "IISL – International Institute of Space Law",
      },
    ],
    title: "Aviation and space attorney",
    family: "industry",
    aliases: [
      "Aviation lawyer",
      "Space lawyer",
      "Aerospace attorney",
      "Air and space law attorney",
    ],
    short:
      "Works on airline regulation, aircraft deals, accident claims and commercial space activity.",
    overview:
      "Aviation lawyers advise airlines, airports, manufacturers and lessors on safety regulation, aircraft finance and liability after accidents. Space lawyers work on launch and satellite licensing, spectrum and the contracts behind commercial space ventures.",
    responsibilities: [
      "Advising on aviation safety and operating regulations",
      "Documenting aircraft purchases, leases and financing",
      "Handling accident and liability claims",
      "Counselling commercial space operators on licensing",
    ],
    exampleDay:
      "The lawyer reviews a lease for a fleet of aircraft in the morning, then joins a call with an operator about a regulatory compliance question. The afternoon goes to research on licensing for a planned satellite launch.",
    employers: [
      "Law firms with aviation or aerospace practices",
      "Airlines and airports",
      "Aircraft manufacturers and lessors",
      "Aviation and space agencies",
    ],
    industries: ["Aviation and aerospace", "Transportation", "Finance"],
    lawCourses: ["Aviation Law", "Space Law", "Administrative Law", "Torts", "International Law"],
    clinics: ["Regulatory or administrative law clinic"],
    internships: [
      "Legal internship with an aviation or space agency",
      "In-house internship at an airline or aerospace company",
    ],
    skills: ["Technical curiosity", "Regulatory analysis", "Transactional drafting"],
    progression: [
      "Associate or agency attorney",
      "Senior associate or in-house counsel",
      "Partner or general counsel of an aerospace company",
    ],
    settings: ["large_firm", "small_mid_firm", "in_house", "government"],
    related: ["maritime-attorney", "federal-agency-attorney", "telecommunications-attorney"],
    areas: ["aviation-space-law", "transportation-law", "administrative-regulatory-law"],
  }),
  attorney({
    slug: "maritime-attorney",
    organizations: [
      {
        name: "Maritime Law Association of the United States",
        url: "https://www.mlaus.org/",
        focus: "Lawyers who practise admiralty and maritime law in the United States.",
        readOn: "2026-12-12",
        pageTitle: "Maritime Law Association",
      },
    ],
    title: "Maritime attorney",
    family: "industry",
    aliases: ["Admiralty lawyer", "Maritime lawyer", "Shipping attorney"],
    short: "Handles shipping, cargo, vessel and seafarer matters under admiralty and maritime law.",
    overview:
      "Maritime lawyers work on the carriage of goods by sea, vessel finance, collisions, salvage, marine insurance and injuries to people who work on the water. Much of the work is litigation or arbitration, alongside transactional work for shipowners and lenders.",
    responsibilities: [
      "Handling cargo damage, collision and salvage claims",
      "Representing injured seafarers or their employers",
      "Documenting vessel purchases, charters and finance",
      "Advising on marine insurance coverage",
    ],
    exampleDay:
      "A maritime lawyer reviews survey reports on cargo damaged in transit, drafts a charter party amendment for a shipowner and prepares for a deposition in an injury case brought by a deckhand.",
    employers: [
      "Law firms with admiralty practices",
      "Shipping companies and ports",
      "Marine insurers",
      "Government maritime agencies",
    ],
    industries: ["Shipping and logistics", "Insurance", "Energy"],
    lawCourses: ["Admiralty Law", "Torts", "Insurance Law", "International Law", "Civil Procedure"],
    clinics: ["Civil litigation clinic"],
    internships: [
      "Summer associate position at a firm with an admiralty practice",
      "Legal internship with a port authority or maritime agency",
    ],
    skills: ["Litigation", "Working with technical experts", "Contract drafting"],
    progression: [
      "Associate",
      "Senior associate or in-house counsel at a shipping company",
      "Partner or general counsel",
    ],
    settings: ["small_mid_firm", "large_firm", "in_house", "government"],
    related: ["aviation-space-attorney", "insurance-attorney", "trade-attorney"],
    areas: ["admiralty-maritime-law", "transportation-law", "insurance-law"],
  }),
  attorney({
    slug: "trade-attorney",
    organizations: [
      {
        name: "Customs and International Trade Bar Association (CITBA)",
        url: "https://citba.org/",
        focus: "Lawyers who practise customs and international trade law.",
        readOn: "2026-12-12",
        pageTitle: "CITBA",
      },
    ],
    title: "International trade attorney",
    family: "industry",
    aliases: [
      "Trade lawyer",
      "Customs attorney",
      "Export controls lawyer",
      "Sanctions attorney",
      "Trade remedies lawyer",
    ],
    short: "Advises on customs, tariffs, export controls, sanctions and trade remedy proceedings.",
    overview:
      "International trade lawyers help companies move goods, technology and money across borders within the rules that governments set. They classify imports, obtain export licenses, screen transactions against sanctions lists and represent clients in trade remedy cases such as antidumping proceedings.",
    responsibilities: [
      "Advising on customs classification, valuation and duties",
      "Obtaining export licenses and building export compliance programs",
      "Screening transactions against sanctions requirements",
      "Representing clients in trade remedy and customs proceedings",
    ],
    exampleDay:
      "The lawyer reviews whether a client's new product needs an export license, then answers a sanctions question about a proposed shipment. In the afternoon the lawyer works on a brief in a trade remedy proceeding.",
    employers: [
      "Law firms with trade practices",
      "Importers, exporters and manufacturers",
      "Federal trade and customs agencies",
      "Trade associations",
    ],
    industries: ["Manufacturing", "Technology", "Retail", "Agriculture"],
    lawCourses: [
      "International Trade Law",
      "Administrative Law",
      "International Business Transactions",
      "National Security Law",
      "International Law",
    ],
    clinics: ["International law or transnational clinic"],
    internships: [
      "Legal internship with a federal trade or customs agency",
      "Summer associate position in an international trade group",
    ],
    skills: ["Regulatory analysis", "Attention to detail", "Cross-border communication"],
    progression: [
      "Associate or agency attorney",
      "Senior associate or in-house trade compliance counsel",
      "Partner, agency leadership or head of trade compliance",
    ],
    settings: ["large_firm", "small_mid_firm", "in_house", "government", "compliance"],
    related: [
      "international-business-attorney",
      "national-security-attorney",
      "compliance-officer",
    ],
    areas: [
      "international-business-trade-law",
      "international-law",
      "administrative-regulatory-law",
    ],
  }),
  attorney({
    slug: "agricultural-food-attorney",
    title: "Agricultural and food attorney",
    family: "industry",
    aliases: ["Agricultural lawyer", "Food law attorney", "Farm lawyer", "Agribusiness counsel"],
    short:
      "Advises farms, food companies and agencies on land, water, safety and food labeling rules.",
    overview:
      "Agricultural and food lawyers serve the people and businesses that grow, process and sell food. They work on farm transactions and succession, water and land use, food safety and labeling, farm programs and the labor and environmental rules that apply to agriculture.",
    responsibilities: [
      "Advising on farm transactions, leases and succession",
      "Counselling food companies on safety and labeling rules",
      "Handling water rights and environmental questions",
      "Advising on government farm programs",
    ],
    exampleDay:
      "An agricultural lawyer reviews a farmland lease and a family succession plan in the morning, then checks a food company's proposed label claims against labeling rules. Later the lawyer researches a water rights question for an irrigation district.",
    employers: [
      "Law firms in rural and agricultural regions",
      "Food and agribusiness companies",
      "Agricultural agencies",
      "Farm and food policy nonprofits",
    ],
    industries: ["Agriculture", "Food and consumer products"],
    lawCourses: [
      "Agricultural Law",
      "Food Law",
      "Water Law",
      "Environmental Law",
      "Administrative Law",
    ],
    clinics: ["Food and agriculture law clinic", "Rural or community economic development clinic"],
    internships: [
      "Legal internship with an agricultural agency",
      "Summer position with a food policy organization",
    ],
    skills: ["Practical problem solving", "Regulatory analysis", "Client counselling"],
    progression: [
      "Associate or agency attorney",
      "Senior attorney or in-house counsel at a food company",
      "Partner or general counsel",
    ],
    settings: ["small_mid_firm", "solo", "in_house", "government", "public_interest"],
    related: ["environmental-attorney", "fda-regulatory-attorney", "estate-planning-attorney"],
    areas: ["agriculture-food-law", "water-law", "environmental-law"],
  }),
  attorney({
    slug: "insurance-attorney",
    organizations: [
      {
        name: "Federation of Defense & Corporate Counsel (FDCC)",
        url: "https://www.thefederation.org/",
        focus: "Civil defense lawyers, insurance counsel and corporate counsel.",
        readOn: "2026-12-12",
        pageTitle: "Home",
      },
      {
        name: "DRI",
        url: "https://www.dri.org/",
        focus:
          "Civil defense lawyers and in-house counsel who defend businesses and individuals in litigation.",
        readOn: "2026-12-12",
        pageTitle: "DRI | Association of Lawyers Defending Business",
      },
    ],
    title: "Insurance attorney",
    family: "industry",
    aliases: [
      "Insurance coverage lawyer",
      "Insurance defense attorney",
      "Insurance regulatory counsel",
    ],
    short:
      "Advises insurers and policyholders on coverage, defends insured parties and handles insurance regulation.",
    overview:
      "Insurance lawyers work on what policies cover and who pays when something goes wrong. Coverage lawyers interpret policies for insurers or policyholders, defense lawyers represent insured people and businesses in lawsuits, and regulatory lawyers advise insurers on licensing and product approval.",
    responsibilities: [
      "Analysing policy language and coverage disputes",
      "Defending insured parties in lawsuits",
      "Advising insurers on regulatory filings and licensing",
      "Litigating bad-faith and coverage claims",
    ],
    exampleDay:
      "The lawyer writes a coverage opinion on whether a policy applies to a flood loss, takes a deposition in a liability case for an insured business and reviews a new policy form an insurer plans to file with regulators.",
    employers: [
      "Law firms with coverage or defense practices",
      "Insurance companies",
      "Policyholder-side firms",
      "State insurance regulators",
    ],
    industries: ["Insurance", "Finance"],
    lawCourses: ["Insurance Law", "Torts", "Contracts", "Civil Procedure", "Evidence"],
    clinics: ["Civil litigation clinic"],
    internships: [
      "Summer associate position in an insurance practice",
      "Legal internship with a state insurance department",
    ],
    skills: ["Contract interpretation", "Litigation", "Analytical writing"],
    progression: [
      "Associate",
      "Senior associate or insurer in-house counsel",
      "Partner or general counsel of an insurer",
    ],
    settings: ["small_mid_firm", "large_firm", "in_house", "government"],
    related: ["personal-injury-attorney", "commercial-litigator", "maritime-attorney"],
    areas: ["insurance-law", "personal-injury-tort-law", "litigation"],
  }),
];
