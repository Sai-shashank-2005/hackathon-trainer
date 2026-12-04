// @vitest-environment node
import { describe, expect, it } from "vitest";
import { evaluateTerminalLab, getLabDefinition } from "@/modules/terminal";

describe("Collaboration terminal lab engine", () => {
  it("validates T-1.1 starter repo hardening and rejects committing .env", () => {
    const failed = evaluateTerminalLab("t-1-1-starter-repo", [
      "git init",
      "git add .",
      'git commit -m "chore: oops committed env"',
    ]);
    expect(failed?.allPassed).toBe(false);

    const passed = evaluateTerminalLab("t-1-1-starter-repo", [
      "git init",
      'echo ".env" >> .gitignore',
      'echo "DATABASE_URL=REPLACE_ME" > .env.example',
      "git add .",
      'git commit -m "chore: initialize starter repo"',
    ]);
    expect(passed?.allPassed).toBe(true);
  });

  it("validates all 8 Collaboration practical labs end-to-end", () => {
    const scenarios: Record<string, string[]> = {
      "t-1-1-starter-repo": [
        "git init",
        'echo ".env" >> .gitignore',
        'echo "DATABASE_URL=REPLACE_ME" > .env.example',
        "git add .",
        'git commit -m "chore: init"',
      ],
      "t-1-2-atomic-commits": [
        "git status",
        "git add login.ts",
        'git commit -m "feat: add login"',
        "git add auth-fix.ts",
        'git commit -m "fix: guard null session"',
        "git add README.md",
        'git commit -m "docs: update readme"',
      ],
      "t-2-1-feature-branch-pr": [
        "git checkout -b feat/user-badge",
        "git add badge.ts",
        'git commit -m "feat: add badge"',
        "git push -u origin feat/user-badge",
        'gh pr create --title "feat: badge" --body "done"',
      ],
      "t-2-2-branch-sync": ["git fetch origin", "git rebase origin/main", "git push"],
      "t-3-1-merge-conflict": [
        "resolve config.ts",
        "npm test",
        "git add config.ts",
        'git commit -m "chore: resolve conflict"',
      ],
      "t-3-2-code-review": [
        "gh pr diff 14",
        'gh pr review 14 --comment -b "Add user_id ownership check"',
        "npm test",
      ],
      "t-4-1-issues-ci": [
        'gh issue create --title "Add CI"',
        "mkdir -p .github/workflows",
        'echo "on: pull_request" > .github/workflows/ci.yml',
        "git add .github/workflows/ci.yml",
        'git commit -m "ci: add workflow"',
        "git push",
        "gh run list",
      ],
      "t-4-2-final-hackathon-challenge": [
        "git checkout -b feat/mvp-ship",
        "npm test",
        "git add .",
        'git commit -m "feat: ship mvp"',
        "git push -u origin feat/mvp-ship",
        'gh pr create --title "feat: mvp" --body "ready"',
      ],
    };

    for (const [labId, commands] of Object.entries(scenarios)) {
      expect(getLabDefinition(labId)).not.toBeNull();
      const result = evaluateTerminalLab(labId, commands);
      expect(result?.allPassed, `Expected ${labId} to pass`).toBe(true);
    }
  });
});
