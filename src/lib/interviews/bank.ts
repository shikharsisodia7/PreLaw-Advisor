import { INTERVIEW_CATEGORIES, type InterviewCategory } from "@/db/schema/planning";

/**
 * PreLaw Advisor's own interview-practice prompts. They were written for this site as general
 * practice and are never presented as questions any particular school asks. Guidance is brief
 * and about preparing an honest answer, not a script.
 */

export { INTERVIEW_CATEGORIES };
export type { InterviewCategory };

export const CATEGORY_LABELS: Record<InterviewCategory, string> = {
  why_law: "Why law",
  why_school: "Why this school",
  personal_statement: "Your application materials",
  behavioral: "Behavioral",
  ethical: "Ethical judgment",
  situational: "Situational",
  career_goals: "Career goals",
  questions_to_ask: "Questions to ask your interviewer",
};

export const ANSWER_STATUSES = ["not_started", "drafting", "practiced", "confident"] as const;
export type AnswerStatus = (typeof ANSWER_STATUSES)[number];
export const ANSWER_STATUS_LABELS: Record<AnswerStatus, string> = {
  not_started: "Not started",
  drafting: "Drafting",
  practiced: "Practiced",
  confident: "Confident",
};

export type BankQuestion = {
  slug: string;
  category: InterviewCategory;
  prompt: string;
  guidance: string;
};

const q = (
  category: InterviewCategory,
  slug: string,
  prompt: string,
  guidance: string,
): BankQuestion => ({ category, slug, prompt, guidance });

export const INTERVIEW_BANK: BankQuestion[] = [
  // Why law
  q(
    "why_law",
    "why-law-now",
    "Why do you want to go to law school, and why now?",
    "Connect a specific experience to what you want to do with a law degree. Explain the timing in a sentence or two; you do not need to justify every year.",
  ),
  q(
    "why_law",
    "first-interest-in-law",
    "When did you first become interested in the law, and how has that interest changed?",
    "Show growth: where the interest started, what you did to test it, and what you understand now that you did not before.",
  ),
  q(
    "why_law",
    "law-vs-other-paths",
    "What other paths did you consider, and why did you choose law over them?",
    "Be candid about real alternatives. The useful part is the reasoning that led you here, not a claim that nothing else appealed.",
  ),
  q(
    "why_law",
    "misconception-about-lawyers",
    "What do you think people misunderstand most about what lawyers do?",
    "Draw on something you have observed or read closely. Avoid sweeping claims about the profession you cannot support.",
  ),
  q(
    "why_law",
    "skill-law-requires",
    "Which skill do you think matters most in legal work, and where have you shown it?",
    "Pick one skill and give one concrete example with a result. Depth beats a list.",
  ),
  // Why this school
  q(
    "why_school",
    "why-this-school",
    "Why are you interested in this school in particular?",
    "Name specifics you have researched yourself (programs, clinics, location, community) and tie each to your goals. Check facts on the school's own site before you mention them.",
  ),
  q(
    "why_school",
    "contribute-to-community",
    "What would you contribute to the law school community?",
    "Point to something you have already done that would carry over: leadership, a perspective, a skill or a commitment.",
  ),
  q(
    "why_school",
    "programs-you-would-use",
    "Which programs, clinics or activities here would you take part in, and why?",
    "Choose one or two and explain what you hope to learn. Say how they connect to what you have done so far.",
  ),
  q(
    "why_school",
    "location-matters",
    "How does the school's location fit your plans?",
    "Be honest about ties, the legal market you are interested in, or practical reasons. Do not assume where graduates work; look at the school's published employment outcomes.",
  ),
  q(
    "why_school",
    "what-else-to-know",
    "Is there anything about you that is not in your application that you want us to know?",
    "Have one short, genuine addition ready. It is fine to say your application covers it and highlight one point.",
  ),
  // Personal statement and materials
  q(
    "personal_statement",
    "walk-through-statement",
    "Walk me through your personal statement. Why did you choose that story?",
    "Summarize in under a minute, then explain why the story matters to you. Expect follow-up questions on any detail you wrote.",
  ),
  q(
    "personal_statement",
    "resume-proudest",
    "Which item on your resume are you proudest of, and why?",
    "Pick something with a clear role and outcome. Explain what you did yourself, not only what the group achieved.",
  ),
  q(
    "personal_statement",
    "explain-a-gap",
    "Can you tell me about a period on your record that you would like to explain, such as a gap or a lower semester?",
    "Give a brief, factual explanation, take responsibility where it fits, and show what changed afterward. Keep it short and forward-looking.",
  ),
  q(
    "personal_statement",
    "addendum-follow-up",
    "Tell me more about something you mentioned in an addendum or optional essay.",
    "Reread every document you submitted before an interview so your answer matches what you wrote.",
  ),
  q(
    "personal_statement",
    "undergrad-studies-connect",
    "How has what you studied shaped the way you think?",
    "Describe a way of reasoning or a habit you built. Any field of study can prepare you; explain what yours taught you.",
  ),
  // Behavioral
  q(
    "behavioral",
    "tell-me-about-yourself",
    "Tell me about yourself.",
    "Prepare a two-minute overview: where you are now, two or three experiences that shaped you, and why law is the next step.",
  ),
  q(
    "behavioral",
    "faced-failure",
    "Describe a time you failed at something. What did you do next?",
    "Choose a real setback, describe your part in it plainly, and spend most of the answer on what you learned and changed.",
  ),
  q(
    "behavioral",
    "conflict-with-teammate",
    "Tell me about a disagreement with a colleague or teammate and how you handled it.",
    "Describe the other person fairly. Show how you listened, what you proposed and how it ended.",
  ),
  q(
    "behavioral",
    "managed-competing-deadlines",
    "Describe a time you had several important deadlines at once. How did you manage?",
    "Explain how you prioritized and communicated. A specific system or habit you still use is a strong detail.",
  ),
  q(
    "behavioral",
    "received-hard-feedback",
    "Tell me about critical feedback you received and what you did with it.",
    "Show that you can hear criticism without defensiveness. Give the concrete change you made afterward.",
  ),
  q(
    "behavioral",
    "led-without-authority",
    "Describe a time you led a group without a formal title.",
    "Focus on how you persuaded or organized people and what the result was.",
  ),
  // Ethical
  q(
    "ethical",
    "witnessed-misconduct",
    "What would you do if you saw a colleague doing something you believed was dishonest?",
    "Walk through how you would gather facts, whom you would raise it with and why. There is rarely one right answer; the reasoning matters.",
  ),
  q(
    "ethical",
    "loyalty-vs-honesty",
    "Describe a time when loyalty to someone and honesty pulled in different directions.",
    "Use a real, low-stakes example if you have one. Explain the values you weighed and what you would do the same or differently.",
  ),
  q(
    "ethical",
    "represent-unpopular-client",
    "How do you feel about representing a client whose views or conduct you find objectionable?",
    "Show that you have thought about the role of advocacy in the legal system and about your own limits. Avoid a rehearsed slogan.",
  ),
  q(
    "ethical",
    "mistake-no-one-noticed",
    "Have you ever made a mistake no one else noticed? What did you do?",
    "Integrity questions reward candor. Explain how you corrected or disclosed it.",
  ),
  q(
    "ethical",
    "rule-you-disagreed-with",
    "Tell me about a rule or policy you disagreed with. How did you respond?",
    "Show respect for process: how you raised the concern, and what you did while the rule stood.",
  ),
  // Situational
  q(
    "situational",
    "group-member-not-contributing",
    "In a law school study group, one member stops contributing. What do you do?",
    "Describe a direct, respectful conversation first, and how you would adjust if that did not work.",
  ),
  q(
    "situational",
    "first-bad-grade",
    "Imagine you receive a disappointing first-semester grade. How do you respond?",
    "Talk about seeking feedback, adjusting your approach and using available resources such as faculty office hours.",
  ),
  q(
    "situational",
    "disagree-with-supervisor",
    "A supervising attorney asks you to take an approach you think is wrong. What do you do?",
    "Show that you would raise the concern with reasons, listen to the answer and know when an issue becomes an ethical one.",
  ),
  q(
    "situational",
    "explain-to-non-lawyer",
    "How would you explain a complicated topic you know well to someone with no background in it?",
    "Pick a real topic and actually explain it briefly. This shows clarity, a core legal skill.",
  ),
  q(
    "situational",
    "competing-commitments",
    "You have committed to a volunteer project and a major assignment is suddenly due the same week. What do you do?",
    "Show honest communication early and how you would keep commitments or renegotiate them responsibly.",
  ),
  // Career goals
  q(
    "career_goals",
    "five-years-after",
    "Where do you see yourself five years after law school?",
    "It is fine to be uncertain. Describe the kind of work that interests you and what you have done to learn about it.",
  ),
  q(
    "career_goals",
    "area-of-law-interest",
    "Which areas of law interest you, and what have you done to explore them?",
    "Name areas of law, not majors. Mention conversations, reading, internships or volunteer work that informed your interest.",
  ),
  q(
    "career_goals",
    "public-vs-private",
    "Are you drawn more to public-interest, government or private practice, and why?",
    "Explain the factors that matter to you. Keep an open mind; many lawyers move between sectors.",
  ),
  q(
    "career_goals",
    "if-not-law",
    "If you do not practice law, how would you use a law degree?",
    "Show you have thought about the range of work law graduates do. Ground it in your interests.",
  ),
  q(
    "career_goals",
    "success-looks-like",
    "What would a successful career look like to you?",
    "Describe your own measures (impact, skills, people you serve, balance). There is no expected answer.",
  ),
  // Questions to ask
  q(
    "questions_to_ask",
    "ask-student-experience",
    "Ask: What do students tend to find most valuable about their first year here?",
    "Ask open questions about experience rather than ones answered on the website. Listen and follow up.",
  ),
  q(
    "questions_to_ask",
    "ask-interviewer-path",
    "Ask: How did your own path lead you to your current role?",
    "Interviewers often enjoy this question. Use what you hear to ask one thoughtful follow-up.",
  ),
  q(
    "questions_to_ask",
    "ask-support-resources",
    "Ask: How do students usually find academic and career support here?",
    "This shows you are planning ahead. Avoid questions about rankings or admission odds.",
  ),
  q(
    "questions_to_ask",
    "ask-community",
    "Ask: How would you describe the student community, and how do students get involved?",
    "Tie the answer back to something you would like to contribute.",
  ),
  q(
    "questions_to_ask",
    "ask-what-surprised",
    "Ask: What surprised you most about this school when you arrived?",
    "Use this with current students or recent graduates for a candid view.",
  ),
];

/** Words that would suggest a question is attributed to a particular school. */
const ATTRIBUTION_PATTERNS = [
  /\buniversity of\b/i,
  /\b(harvard|yale|stanford|columbia|berkeley|georgetown|santa clara)\b/i,
  /\b[A-Z][a-z]+ (law school|school of law|college of law|university)\b/,
  /\basked (at|by)\b/i,
  /\breal interview question\b/i,
];

function contentProblems(x: BankQuestion, cats: ReadonlySet<string>): string[] {
  const problems: string[] = [];
  if (!cats.has(x.category)) problems.push(`${x.slug}: unknown category ${x.category}`);
  if (x.prompt.length < 10 || x.prompt.length > 500) problems.push(`${x.slug}: prompt length`);
  if (!x.guidance || x.guidance.length > 600) problems.push(`${x.slug}: guidance length`);
  for (const p of ATTRIBUTION_PATTERNS)
    if (p.test(x.prompt) || p.test(x.guidance))
      problems.push(`${x.slug}: may name or attribute to a school`);
  return problems;
}

/** Problems with the bank; an empty list means it may be published. */
export function validateInterviewBank(bank: BankQuestion[] = INTERVIEW_BANK): string[] {
  const problems: string[] = [];
  const slugs = new Set<string>();
  const cats = new Set<string>(INTERVIEW_CATEGORIES);
  for (const x of bank) {
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(x.slug)) problems.push(`${x.slug}: bad slug`);
    if (slugs.has(x.slug)) problems.push(`${x.slug}: duplicate slug`);
    slugs.add(x.slug);
    problems.push(...contentProblems(x, cats));
  }
  for (const c of INTERVIEW_CATEGORIES)
    if (!bank.some((x) => x.category === c)) problems.push(`no questions in ${c}`);
  return problems;
}
