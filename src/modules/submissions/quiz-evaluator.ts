import curriculum from "../../../db/curriculum.json";
import { AppError } from "@/lib/api/errors";

// This module is imported only by the server submission service. Answer keys are
// never stored in public task verification_config or passed to Client Components.
export function evaluateQuiz(quizId: unknown, answers: unknown) {
  const quiz = curriculum
    .flatMap((track) => track.levels)
    .find((level) => level.quiz_id === quizId);
  if (!quiz)
    throw new AppError(
      "UNPROCESSABLE_ENTITY",
      "This quiz is not configured for automatic grading."
    );
  if (
    !Array.isArray(answers) ||
    answers.length !== quiz.questions.length ||
    answers.some(
      (answer, index) =>
        !Number.isInteger(answer) || answer < 0 || answer >= quiz.questions[index]!.options.length
    )
  ) {
    throw new AppError("VALIDATION_ERROR", "Select one answer for every question.");
  }
  const correct = quiz.questions.filter(
    (question, index) => question.answer === answers[index]
  ).length;
  return {
    passed: correct === quiz.questions.length,
    feedback: `${correct} of ${quiz.questions.length} answers correct.${correct === quiz.questions.length ? " Knowledge check passed." : " Review the learning card and try again."}`,
  };
}
