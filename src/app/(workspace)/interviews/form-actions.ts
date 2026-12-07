"use server";

import { redirect } from "next/navigation";
import {
  deleteInterviewAnswer,
  markInterviewPracticed,
  markQuestionPracticed,
  saveInterviewAnswer,
  type AnswerInput,
} from "@/server/actions/interviews";
import { backWith, str } from "@/server/forms";

/* Form adapters for the interview pages: read the form, call the action, redirect with a flash. */

const backPath = (fd: FormData) => {
  const b = str(fd, "back");
  return b.startsWith("/interviews") ? b : "/interviews";
};

export async function saveAnswerForm(fd: FormData) {
  const res = await saveInterviewAnswer({
    answerId: str(fd, "answerId"),
    questionId: str(fd, "questionId"),
    customQuestion: fd.has("customQuestion") ? str(fd, "customQuestion") : null,
    applicationId: str(fd, "applicationId"),
    answer: str(fd, "answer"),
    notes: str(fd, "notes"),
    status: (str(fd, "status") || "drafting") as AnswerInput["status"],
  });
  backWith(backPath(fd), res, "Answer saved.");
}

export async function addCustomQuestionForm(fd: FormData) {
  const res = await saveInterviewAnswer({
    customQuestion: str(fd, "customQuestion"),
    applicationId: str(fd, "applicationId"),
    status: "not_started",
  });
  if (res.ok) redirect(`/interviews/a/${res.data.id}?ok=${encodeURIComponent("Question added.")}`);
  backWith("/interviews", res);
}

export async function practiceAnswerForm(fd: FormData) {
  backWith(backPath(fd), await markInterviewPracticed(str(fd, "answerId")), "Practice recorded.");
}

export async function practiceQuestionForm(fd: FormData) {
  backWith(backPath(fd), await markQuestionPracticed(str(fd, "questionId")), "Practice recorded.");
}

export async function deleteAnswerForm(fd: FormData) {
  const res = await deleteInterviewAnswer(str(fd, "answerId"));
  const back = backPath(fd);
  backWith(
    back.startsWith("/interviews/a/") && res.ok ? "/interviews" : back,
    res,
    "Answer deleted.",
  );
}
