import type { Metadata } from "next";

export const metadata: Metadata = { title: "Privacy" };

export default function PrivacyPage() {
  return (
    <article className="mx-auto max-w-3xl space-y-5 px-4 py-10 sm:px-6">
      <h1 className="text-4xl font-semibold">Privacy</h1>
      <h2 className="text-2xl font-semibold">What we store</h2>
      <p>
        Your account (name, email, password hash) and the planning information you choose to enter:
        profile and test scores, saved schools, applications, checklists, essays and their versions,
        recommenders, deadlines, decisions, scholarship offers, notes and uploaded documents.
      </p>
      <h2 className="text-2xl font-semibold">Who can see it</h2>
      <p>
        Only you. Private data is isolated per account both in application code and by database
        row-level security. Documents are kept in private storage and can only be downloaded through
        short-lived links issued to you after sign-in.
      </p>
      <h2 className="text-2xl font-semibold">Analytics</h2>
      <p>
        PreLaw Advisor does not use third-party analytics or advertising trackers. Your essays,
        documents, scores and application records are never sent to analytics services.
      </p>
      <h2 className="text-2xl font-semibold">The AI advisor</h2>
      <p>
        If the optional advisor is enabled, your question and the records shown with the answer are
        sent to the AI provider to generate an explanation. Your scores are included only if you
        tick &ldquo;Include my test scores and GPA&rdquo;. The advisor never receives your essays or
        documents.
      </p>
      <h2 className="text-2xl font-semibold">Deleting your data</h2>
      <p>
        You can permanently delete your account and everything in it from Account settings at any
        time.
      </p>
    </article>
  );
}
