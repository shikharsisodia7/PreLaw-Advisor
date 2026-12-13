import { attorney } from "../builders";
import type { CareerSeed } from "../types";

/** Technology and intellectual property roles. */
export const TECHNOLOGY_CAREERS: CareerSeed[] = [
  attorney({
    slug: "patent-attorney",
    organizations: [
      {
        name: "American Intellectual Property Law Association (AIPLA)",
        url: "https://www.aipla.org/",
        focus:
          "Lawyers and patent agents who work in patent, trademark, copyright and trade secret law.",
        readOn: "2026-12-12",
        pageTitle: "Home",
      },
      {
        name: "Intellectual Property Owners Association (IPO)",
        url: "https://ipo.org/",
        focus:
          "Companies and individuals who own patents, trademarks and copyrights, and their IP lawyers.",
        readOn: "2026-12-12",
        pageTitle: "Home - Intellectual Property Owners Association",
      },
      {
        name: "National Association of Patent Practitioners (NAPP)",
        url: "https://napp.org/",
        focus: "Patent agents and patent attorneys registered to practise before the USPTO.",
        readOn: "2026-12-12",
        pageTitle: "NAPP",
      },
    ],
    title: "Patent attorney",
    family: "technology",
    aliases: ["Patent lawyer", "Patent prosecutor", "Patent litigator", "IP attorney"],
    short: "A lawyer registered with the USPTO who obtains, licenses and litigates patents.",
    overview:
      "Patent attorneys combine a technical background with legal training. Some spend their days preparing and prosecuting patent applications before the U.S. Patent and Trademark Office; others advise on licensing and freedom to operate, or litigate patent disputes in court.",
    responsibilities: [
      "Drafting patent applications with inventors",
      "Responding to examiner rejections during prosecution",
      "Analysing whether a product may infringe another party's patent",
      "Litigating or negotiating patent disputes and licenses",
    ],
    exampleDay:
      "The morning starts with an inventor interview to understand a new sensor design. Midday goes to drafting claims for that application, and the afternoon to a response arguing that an examiner misread the prior art. Late in the day the attorney reviews a licensing term sheet for a client.",
    employers: [
      "Intellectual property boutiques",
      "Law firms with patent practices",
      "Technology and life sciences companies",
      "Federal government agencies",
    ],
    industries: ["Technology", "Life sciences", "Manufacturing"],
    certification:
      "In addition to bar admission, patent attorneys are registered to practise before the USPTO. Registration requires passing the USPTO registration examination and showing scientific and technical training; an attorney who files a certificate of good standing from a state's highest court is registered as a patent attorney.",
    majorsNote:
      "No particular major is required for law school. Registration with the USPTO, however, requires demonstrated scientific and technical training, which the USPTO's General Requirements Bulletin describes mainly through degrees in the sciences and engineering.",
    lawCourses: [
      "Patent Law",
      "Intellectual Property Survey",
      "Patent Prosecution",
      "Technology Licensing",
      "Civil Procedure",
    ],
    clinics: ["Intellectual property or patent clinic"],
    internships: [
      "Summer associate position in an IP practice",
      "Internship or technical role in a company's IP department",
    ],
    skills: [
      "Technical understanding",
      "Precise claim drafting",
      "Explaining technology in plain language",
    ],
    progression: [
      "Patent agent or technical specialist (some begin here before law school)",
      "Patent associate",
      "Partner or in-house IP counsel",
    ],
    settings: ["large_firm", "small_mid_firm", "in_house", "government"],
    related: ["patent-agent", "trademark-copyright-attorney", "technology-ai-counsel"],
    areas: ["patent-law", "intellectual-property"],
    sources: ["uspto_practitioner", "uspto_grb"],
  }),
  {
    slug: "patent-agent",
    organizations: [
      {
        name: "National Association of Patent Practitioners (NAPP)",
        url: "https://napp.org/",
        focus: "Patent agents and patent attorneys registered to practise before the USPTO.",
        readOn: "2026-12-12",
        pageTitle: "NAPP",
      },
      {
        name: "American Intellectual Property Law Association (AIPLA)",
        url: "https://www.aipla.org/",
        focus:
          "Lawyers and patent agents who work in patent, trademark, copyright and trade secret law.",
        readOn: "2026-12-12",
        pageTitle: "Home",
      },
    ],
    title: "Patent agent",
    family: "technology",
    pathway: "non_jd",
    aliases: ["Registered patent agent", "Patent practitioner", "Technical patent specialist"],
    short: "Prepares and prosecutes patent applications before the USPTO without a law license.",
    overview:
      "Patent agents are registered by the U.S. Patent and Trademark Office to represent inventors in patent matters before the Office. They work closely with scientists and engineers to describe inventions and guide applications through examination. Their registration covers practice before the USPTO; it is not a license to practise law generally.",
    responsibilities: [
      "Interviewing inventors and studying their technical disclosures",
      "Drafting patent applications and claims",
      "Responding to office actions from patent examiners",
      "Searching prior art and summarizing what it shows",
    ],
    exampleDay:
      "A patent agent reviews an engineer's invention disclosure in the morning, drafts a set of claims after lunch, and spends the afternoon on a response to an examiner's rejection, comparing the claims against the cited references.",
    employers: [
      "Intellectual property law firms",
      "Corporate patent departments",
      "Universities' technology transfer offices",
    ],
    industries: ["Technology", "Life sciences", "Manufacturing"],
    educationMinimum: "bachelor",
    requiresJd: "not_required",
    requiresLicense: "not_required",
    certification:
      "USPTO registration. Applicants must pass the USPTO registration examination (the USPTO states that passing requires 63 of 90 scored questions) and show the scientific and technical training described in the USPTO's General Requirements Bulletin. Registrants who are not attorneys in good standing are registered as patent agents.",
    educationNotes:
      "USPTO registration rests on scientific and technical qualifications, which the General Requirements Bulletin describes mainly through degrees in listed scientific and engineering fields, with other routes reviewed case by case. A J.D. is not needed to register as a patent agent.",
    licensingNotes:
      "No law license is required. Registration as a patent agent covers practice before the USPTO in patent matters; it is not a license to practise law generally.",
    majorsNote:
      "This is the one role in this guide with a technical credential requirement: the USPTO requires demonstrated scientific and technical training, usually shown by a degree in a science or engineering field listed in its General Requirements Bulletin.",
    lawCourses: [],
    clinics: [],
    internships: [
      "Technical specialist or patent trainee role at an IP firm",
      "Internship in a university technology transfer office",
    ],
    skills: ["Technical depth in a field", "Precise writing", "Patience with detail"],
    progression: [
      "Technical specialist or patent trainee",
      "Registered patent agent",
      "Senior agent, or law school to become a patent attorney",
    ],
    settings: ["large_firm", "small_mid_firm", "in_house"],
    related: ["patent-attorney", "trademark-copyright-attorney", "paralegal"],
    areas: ["patent-law", "intellectual-property"],
    sources: ["uspto_practitioner", "uspto_grb"],
  },
  attorney({
    slug: "trademark-copyright-attorney",
    organizations: [
      {
        name: "International Trademark Association (INTA)",
        url: "https://www.inta.org/",
        focus: "Brand owners and the lawyers and other professionals who protect trademarks.",
        readOn: "2026-12-12",
        pageTitle: "Home - International Trademark Association",
      },
      {
        name: "The Copyright Society",
        url: "https://copyrightsociety.org/",
        focus: "Lawyers, scholars and professionals who work with copyright.",
        readOn: "2026-12-12",
        pageTitle: "Home | The Copyright Society - The Copyright Society",
      },
      {
        name: "American Intellectual Property Law Association (AIPLA)",
        url: "https://www.aipla.org/",
        focus:
          "Lawyers and patent agents who work in patent, trademark, copyright and trade secret law.",
        readOn: "2026-12-12",
        pageTitle: "Home",
      },
    ],
    title: "Trademark and copyright attorney",
    family: "technology",
    aliases: ["Trademark lawyer", "Copyright lawyer", "Brand protection counsel", "IP counsel"],
    short: "Protects brands and creative works, and handles disputes when others copy them.",
    overview:
      "Trademark and copyright lawyers help clients choose and register brand names, protect creative work and enforce those rights online and in court. The work runs from clearance searches and registrations to licensing deals and infringement disputes.",
    responsibilities: [
      "Clearing and registering trademarks",
      "Advising on copyright ownership and fair use",
      "Sending and answering infringement demands",
      "Negotiating licenses for brands and content",
    ],
    exampleDay:
      "The lawyer reviews a clearance search for a client's new product name, drafts a response to an examining attorney's refusal and advises a media client on whether a planned use of archival footage needs a license.",
    employers: [
      "Intellectual property boutiques",
      "Law firms",
      "Consumer brands and media companies",
    ],
    industries: ["Consumer products", "Media and entertainment", "Technology"],
    lawCourses: [
      "Trademark Law",
      "Copyright Law",
      "Intellectual Property Survey",
      "Unfair Competition",
      "Licensing",
    ],
    clinics: ["Intellectual property clinic", "Arts and entertainment law clinic"],
    internships: [
      "Summer associate position in an IP group",
      "Legal internship in a company's brand protection team",
    ],
    skills: ["Judgment about consumer perception", "Negotiation", "Clear writing"],
    progression: ["Associate", "Senior associate", "Partner or in-house IP counsel"],
    settings: ["large_firm", "small_mid_firm", "in_house"],
    related: ["patent-attorney", "entertainment-attorney", "media-attorney"],
    areas: ["trademark-law", "copyright-law", "intellectual-property"],
  }),
  attorney({
    slug: "privacy-counsel",
    organizations: [
      {
        name: "International Association of Privacy Professionals (IAPP)",
        url: "https://iapp.org/",
        focus:
          "Privacy, data protection and AI governance professionals, lawyers and non-lawyers alike.",
        readOn: "2026-12-12",
        pageTitle: "IAPP",
      },
      {
        name: "International Technology Law Association (ITechLaw)",
        url: "https://www.itechlaw.org/",
        focus: "Lawyers who work on technology law, from contracts to data and AI.",
        readOn: "2026-12-12",
        pageTitle: "Home | ITechLaw",
      },
    ],
    title: "Privacy counsel",
    family: "technology",
    aliases: ["Privacy attorney", "Data protection lawyer", "Privacy lawyer"],
    short: "Advises organizations on collecting, using and protecting personal information.",
    overview:
      "Privacy lawyers help organizations handle personal information lawfully. They interpret overlapping state, federal and foreign privacy rules, build privacy programs, review products before launch and respond when data is mishandled.",
    responsibilities: [
      "Reviewing products and data flows for privacy risk",
      "Drafting privacy notices and data processing agreements",
      "Building compliance programs across jurisdictions",
      "Responding to regulator inquiries and data incidents",
    ],
    exampleDay:
      "Privacy counsel joins a product design review to ask how a new feature uses location data, then edits a data processing agreement with a vendor and finishes by mapping which state privacy laws apply to a planned launch.",
    employers: ["Technology companies", "Law firms", "Health systems", "Privacy regulators"],
    industries: ["Technology", "Health care", "Finance", "Retail"],
    lawCourses: [
      "Information Privacy Law",
      "Cybersecurity Law",
      "Internet Law",
      "Administrative Law",
      "Comparative Data Protection",
    ],
    clinics: ["Technology law and policy clinic"],
    internships: [
      "Privacy team internship at a company",
      "Legal internship with a consumer protection regulator",
    ],
    skills: [
      "Translating rules into product requirements",
      "Risk assessment",
      "Collaboration with engineers",
    ],
    progression: [
      "Associate or privacy counsel",
      "Senior privacy counsel",
      "Chief privacy officer or partner",
    ],
    settings: ["in_house", "large_firm", "government", "compliance"],
    related: ["cybersecurity-attorney", "technology-ai-counsel", "compliance-officer"],
    areas: ["data-privacy-law", "technology-law", "consumer-law"],
  }),
  attorney({
    slug: "technology-ai-counsel",
    organizations: [
      {
        name: "International Technology Law Association (ITechLaw)",
        url: "https://www.itechlaw.org/",
        focus: "Lawyers who work on technology law, from contracts to data and AI.",
        readOn: "2026-12-12",
        pageTitle: "Home | ITechLaw",
      },
      {
        name: "International Association of Privacy Professionals (IAPP)",
        url: "https://iapp.org/",
        focus:
          "Privacy, data protection and AI governance professionals, lawyers and non-lawyers alike.",
        readOn: "2026-12-12",
        pageTitle: "IAPP",
      },
    ],
    title: "Technology and AI counsel",
    family: "technology",
    aliases: ["Technology lawyer", "AI counsel", "Tech transactions attorney", "Product counsel"],
    short:
      "Advises on software deals, product launches and the emerging law of artificial intelligence.",
    overview:
      "Technology counsel negotiate software, cloud and data agreements and advise product teams on legal risk. A growing share of the work concerns artificial intelligence: how models are trained, what outputs may infringe or mislead, and how new AI-specific rules apply.",
    responsibilities: [
      "Negotiating software licenses, cloud and data agreements",
      "Advising product teams before launches",
      "Assessing legal risk in training and deploying AI systems",
      "Tracking new technology regulation and explaining it internally",
    ],
    exampleDay:
      "A product counsel reviews launch plans for a feature that uses a third-party AI model, negotiates indemnity terms in the model provider's contract and writes a short internal guide on a newly adopted state AI law.",
    employers: ["Technology companies", "Law firms", "Startups"],
    industries: ["Technology", "Finance", "Health care"],
    lawCourses: [
      "Internet Law",
      "Artificial Intelligence and the Law",
      "Technology Licensing",
      "Intellectual Property Survey",
      "Information Privacy Law",
    ],
    clinics: ["Technology law and policy clinic", "Entrepreneurship clinic"],
    internships: [
      "Legal internship at a technology company",
      "Summer associate position in a technology transactions group",
    ],
    skills: ["Understanding how software works", "Drafting", "Practical risk judgment"],
    progression: [
      "Associate or product counsel",
      "Senior counsel",
      "Head of product legal or partner",
    ],
    settings: ["in_house", "large_firm", "small_mid_firm"],
    related: ["privacy-counsel", "legal-technologist", "patent-attorney"],
    areas: ["technology-law", "artificial-intelligence-law", "commercial-law"],
  }),
  attorney({
    slug: "cybersecurity-attorney",
    organizations: [
      {
        name: "International Association of Privacy Professionals (IAPP)",
        url: "https://iapp.org/",
        focus:
          "Privacy, data protection and AI governance professionals, lawyers and non-lawyers alike.",
        readOn: "2026-12-12",
        pageTitle: "IAPP",
      },
      {
        name: "ISACA",
        url: "https://www.isaca.org/",
        focus: "IT audit, governance, risk and security professionals.",
        readOn: "2026-12-12",
        pageTitle: "ISACA | Empowering Careers. Advancing Trust in Technology.",
      },
      {
        name: "International Technology Law Association (ITechLaw)",
        url: "https://www.itechlaw.org/",
        focus: "Lawyers who work on technology law, from contracts to data and AI.",
        readOn: "2026-12-12",
        pageTitle: "Home | ITechLaw",
      },
    ],
    title: "Cybersecurity attorney",
    family: "technology",
    aliases: ["Data breach lawyer", "Incident response counsel", "Cyber lawyer"],
    short: "Prepares organizations for security incidents and guides them through breaches.",
    overview:
      "Cybersecurity lawyers help organizations meet security obligations, plan for incidents and respond when systems are compromised. During a breach they coordinate forensic investigators, notification decisions and contact with regulators and law enforcement.",
    responsibilities: [
      "Leading legal response to security incidents",
      "Advising on breach notification obligations",
      "Reviewing security terms in vendor contracts",
      "Running incident response exercises with clients",
    ],
    exampleDay:
      "The day starts with an urgent call about a ransomware attack at a client. The attorney engages a forensic firm, works out which notification deadlines apply and drafts a holding statement, then returns to reviewing a client's incident response plan.",
    employers: ["Law firms", "Companies with security and legal teams", "Government agencies"],
    industries: ["Technology", "Finance", "Health care", "Critical infrastructure"],
    lawCourses: [
      "Cybersecurity Law",
      "Information Privacy Law",
      "National Security Law",
      "Computer Crime",
      "Administrative Law",
    ],
    clinics: ["Technology law clinic", "Cybersecurity or national security clinic"],
    internships: [
      "Summer associate position in a privacy and security group",
      "Legal internship with a government cyber agency",
    ],
    skills: ["Calm under pressure", "Technical fluency", "Coordination across teams"],
    progression: [
      "Associate",
      "Senior associate or security counsel",
      "Partner or chief privacy and security counsel",
    ],
    settings: ["large_firm", "in_house", "government"],
    related: ["privacy-counsel", "national-security-attorney", "white-collar-attorney"],
    areas: ["cybersecurity-law", "data-privacy-law", "technology-law"],
  }),
  attorney({
    slug: "telecommunications-attorney",
    organizations: [
      {
        name: "Federal Communications Bar Association (FCBA)",
        url: "https://www.fcba.org/",
        focus: "Lawyers and policy professionals working on communications and technology law.",
        readOn: "2026-12-12",
        pageTitle: "Home - Federal Communications Bar Association",
      },
    ],
    title: "Telecommunications attorney",
    family: "technology",
    aliases: ["Communications lawyer", "Telecom lawyer", "Spectrum attorney"],
    short: "Advises carriers, broadcasters and tech firms on communications regulation and deals.",
    overview:
      "Telecommunications lawyers work on the rules that govern networks, spectrum, broadband and broadcasting. They represent clients before communications regulators, negotiate infrastructure deals and follow policy debates that shape the industry.",
    responsibilities: [
      "Preparing filings before communications regulators",
      "Advising on licensing and spectrum transactions",
      "Negotiating network and infrastructure agreements",
      "Tracking rulemakings and preparing comments",
    ],
    exampleDay:
      "A telecom lawyer drafts comments in a pending rulemaking, reviews a tower lease for a wireless client and joins a call with a regulator's staff about a license transfer application.",
    employers: ["Law firms", "Carriers and broadcasters", "Communications regulators"],
    industries: ["Telecommunications", "Media", "Technology"],
    lawCourses: [
      "Communications Law",
      "Administrative Law",
      "Internet Law",
      "Antitrust",
      "Regulated Industries",
    ],
    clinics: ["Technology and communications policy clinic"],
    internships: [
      "Legal internship with a communications regulator",
      "Summer associate position in a communications practice",
    ],
    skills: ["Regulatory analysis", "Policy writing", "Technical curiosity"],
    progression: [
      "Associate or agency attorney",
      "Senior associate",
      "Partner, agency leadership or in-house regulatory counsel",
    ],
    settings: ["large_firm", "government", "in_house", "policy"],
    related: ["media-attorney", "federal-agency-attorney", "technology-ai-counsel"],
    areas: ["media-communications-law", "administrative-regulatory-law", "technology-law"],
  }),
  attorney({
    slug: "fintech-regulatory-counsel",
    organizations: [
      {
        name: "American College of Consumer Financial Services Lawyers",
        url: "https://accfsl.org/",
        focus:
          "Lawyers, regulators and academics in consumer financial services law; membership is by election.",
        readOn: "2026-12-12",
        pageTitle: "American College of Consumer Financial Services Lawyers - ACCFSL",
      },
      {
        name: "International Technology Law Association (ITechLaw)",
        url: "https://www.itechlaw.org/",
        focus: "Lawyers who work on technology law, from contracts to data and AI.",
        readOn: "2026-12-12",
        pageTitle: "Home | ITechLaw",
      },
    ],
    title: "Fintech regulatory counsel",
    family: "technology",
    aliases: ["Fintech lawyer", "Payments counsel", "Digital assets lawyer", "Crypto counsel"],
    short: "Guides payments, lending and digital asset companies through financial regulation.",
    overview:
      "Fintech counsel advise companies that offer financial services through technology: payments, lending platforms, digital banking and digital assets. They work out which licenses a product needs, how consumer finance rules apply and how to work with bank partners and regulators.",
    responsibilities: [
      "Analysing licensing needs for new financial products",
      "Advising on consumer finance and anti-money-laundering rules",
      "Negotiating partnerships with banks",
      "Responding to examinations and regulator inquiries",
    ],
    exampleDay:
      "The lawyer reviews a new payments feature to see whether it triggers money transmitter licensing, joins a call with a partner bank's compliance team and edits consumer disclosures for a lending product.",
    employers: ["Fintech companies", "Law firms", "Banks", "Financial regulators"],
    industries: ["Finance", "Technology"],
    lawCourses: [
      "Banking Regulation",
      "Financial Technology Law",
      "Consumer Financial Protection",
      "Securities Regulation",
      "Administrative Law",
    ],
    clinics: ["Consumer law clinic", "Entrepreneurship clinic"],
    internships: [
      "Legal or compliance internship at a fintech company",
      "Legal internship with a financial regulator",
    ],
    skills: ["Regulatory mapping", "Product sense", "Clear advice under uncertainty"],
    progression: [
      "Associate or regulatory counsel",
      "Senior counsel",
      "General counsel or chief compliance officer",
    ],
    settings: ["in_house", "large_firm", "government", "compliance"],
    related: ["banking-finance-attorney", "compliance-officer", "securities-attorney"],
    areas: ["fintech-law", "banking-financial-services", "consumer-law"],
  }),
];
