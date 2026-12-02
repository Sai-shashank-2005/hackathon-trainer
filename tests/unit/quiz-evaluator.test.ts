// @vitest-environment node
import { describe, expect, it } from "vitest";
import { evaluateQuiz } from "@/modules/submissions/quiz-evaluator";

describe("server quiz grading", () => {
  it("rejects incorrect answers without awarding a pass", () => {
    expect(evaluateQuiz("github-1", [1, 0]).passed).toBe(false);
    expect(evaluateQuiz("github-1", [0, 1]).passed).toBe(true);
  });
  it("fails closed on unknown quizzes, missing answers and malformed choices", () => {
    expect(() => evaluateQuiz("missing", [0, 1])).toThrow();
    for (const answers of [undefined, [], [0], [0, 1, 2], [0, "1"], [0, -1], [0, 10]]) {
      expect(() => evaluateQuiz("github-1", answers)).toThrow();
    }
  });
});
