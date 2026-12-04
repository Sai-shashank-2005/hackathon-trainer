export interface LabCommit {
  hash: string;
  message: string;
  branch: string;
  files: string[];
}

export interface LabPullRequest {
  number: number;
  title: string;
  body: string;
  headBranch: string;
  baseBranch: string;
  status: "open" | "merged";
  diff?: string;
  comments: string[];
}

export interface LabObjective {
  id: string;
  label: string;
  hint: string;
  check: (state: LabState) => boolean;
}

export interface LabState {
  labId: string;
  repoName: string;
  gitInitialized: boolean;
  currentBranch: string;
  branches: string[];
  pushedBranches: string[];
  fetchedOrigin: boolean;
  syncedWithOriginMain: boolean;
  originAheadBy: number;
  files: Record<string, string>;
  dirs: string[];
  modifiedFiles: string[];
  stagedFiles: string[];
  conflictedFiles: string[];
  mergeInProgress: boolean;
  commits: LabCommit[];
  pullRequests: LabPullRequest[];
  issues: Array<{ number: number; title: string }>;
  ciRuns: Array<{ id: number; workflow: string; status: "success" | "queued" }>;
  testsPassed: boolean;
  inspectedPrDiff: boolean;
  checkedCiRuns: boolean;
  checkedStatus: boolean;
}

export interface TerminalEntry {
  kind: "stdout" | "stderr" | "info" | "success";
  text: string;
}

export interface LabDefinition {
  labId: string;
  title: string;
  repoName: string;
  welcomeBanner: string;
  suggestedCommands: string[];
  createInitialState: () => LabState;
  objectives: LabObjective[];
  resolvedFiles?: Record<string, string>;
}

function tokenizeCommand(input: string): string[] {
  const tokens: string[] = [];
  let current = "";
  let quote: '"' | "'" | null = null;
  let escapeNext = false;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i]!;
    if (escapeNext) {
      current += ch === "n" ? "\n" : ch;
      escapeNext = false;
      continue;
    }
    if (ch === "\\" && quote !== "'") {
      escapeNext = true;
      continue;
    }
    if (quote) {
      if (ch === quote) {
        quote = null;
      } else {
        current += ch;
      }
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (/\s/.test(ch)) {
      if (current.length > 0) {
        tokens.push(current);
        current = "";
      }
      continue;
    }
    if (ch === ">" && current.length > 0) {
      tokens.push(current);
      current = "";
      if (input[i + 1] === ">") {
        tokens.push(">>");
        i++;
      } else {
        tokens.push(">");
      }
      continue;
    }
    if (ch === ">") {
      if (input[i + 1] === ">") {
        tokens.push(">>");
        i++;
      } else {
        tokens.push(">");
      }
      continue;
    }
    current += ch;
  }
  if (current.length > 0) {
    tokens.push(current);
  }
  return tokens;
}

function isIgnored(file: string, files: Record<string, string>): boolean {
  const gitignore = files[".gitignore"];
  if (!gitignore) return false;
  const patterns = gitignore
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith("#"));
  return patterns.some((pat) => {
    const clean = pat.replace(/\/$/, "");
    return file === clean || file.startsWith(`${clean}/`);
  });
}

function makeHash(index: number, message: string): string {
  let acc = 0x1a2b3c + index * 97;
  for (let i = 0; i < message.length; i++) {
    acc = (acc * 31 + message.charCodeAt(i)) >>> 0;
  }
  return acc.toString(16).padStart(7, "0").slice(0, 7);
}

function hasConflictMarkers(content: string): boolean {
  return content.includes("<<<<<<<") && content.includes("=======") && content.includes(">>>>>>>");
}

function createBaseState(labId: string, repoName: string, overrides?: Partial<LabState>): LabState {
  return {
    labId,
    repoName,
    gitInitialized: true,
    currentBranch: "main",
    branches: ["main"],
    pushedBranches: ["main"],
    fetchedOrigin: false,
    syncedWithOriginMain: true,
    originAheadBy: 0,
    files: {},
    dirs: [],
    modifiedFiles: [],
    stagedFiles: [],
    conflictedFiles: [],
    mergeInProgress: false,
    commits: [],
    pullRequests: [],
    issues: [],
    ciRuns: [],
    testsPassed: false,
    inspectedPrDiff: false,
    checkedCiRuns: false,
    checkedStatus: false,
    ...overrides,
  };
}

const LAB_DEFINITIONS: Record<string, LabDefinition> = {
  "t-1-1-starter-repo": {
    labId: "t-1-1-starter-repo",
    title: "Initialize & Harden a Team Starter Repository",
    repoName: "starter-app",
    welcomeBanner:
      "Connected to sandbox:~/starter-app. Inspect the files (`ls -la`) and harden the repo before committing.",
    suggestedCommands: [
      "ls -la",
      "git init",
      'echo ".env" >> .gitignore',
      'echo "node_modules/" >> .gitignore',
      'echo "DATABASE_URL=REPLACE_ME" > .env.example',
      "git status",
      "git add .",
      'git commit -m "chore: initialize starter repo"',
    ],
    createInitialState: () =>
      createBaseState("t-1-1-starter-repo", "starter-app", {
        gitInitialized: false,
        branches: [],
        pushedBranches: [],
        files: {
          "app.js": 'console.log("DEVQUEST Starter App");\n',
          "package.json": '{\n  "name": "starter-app",\n  "version": "1.0.0"\n}\n',
          ".env": "DATABASE_URL=postgres://prod:supersecret@db.internal/app\n",
        },
        modifiedFiles: ["app.js", "package.json", ".env"],
      }),
    objectives: [
      {
        id: "git-init",
        label: "Initialize Git repository (git init)",
        hint: "Run: git init",
        check: (s) => s.gitInitialized,
      },
      {
        id: "gitignore",
        label: "Ignore .env in .gitignore",
        hint: 'Run: echo ".env" >> .gitignore',
        check: (s) => isIgnored(".env", s.files),
      },
      {
        id: "env-example",
        label: "Create .env.example with placeholder variables",
        hint: 'Run: echo "DATABASE_URL=REPLACE_ME" > .env.example',
        check: (s) =>
          Boolean(s.files[".env.example"]?.trim()) &&
          !s.files[".env.example"]!.includes("supersecret"),
      },
      {
        id: "safe-commit",
        label: "Commit safe starter files without committing .env",
        hint: 'Run: git add . && then git commit -m "chore: initialize starter repo"',
        check: (s) =>
          s.commits.length >= 1 &&
          s.commits.some(
            (c) =>
              !c.files.includes(".env") &&
              (c.files.includes(".gitignore") || c.files.includes(".env.example"))
          ) &&
          !s.commits.some((c) => c.files.includes(".env")),
      },
    ],
  },

  "t-1-2-atomic-commits": {
    labId: "t-1-2-atomic-commits",
    title: "Refactor Mixed Work into Atomic Conventional Commits",
    repoName: "collab-app",
    welcomeBanner:
      "Connected to sandbox:~/collab-app (main). Three unrelated files are modified. Commit each with its own Conventional Commit prefix.",
    suggestedCommands: [
      "git status",
      "git add login.ts",
      'git commit -m "feat: add login handler"',
      "git add auth-fix.ts",
      'git commit -m "fix: guard null session token"',
      "git add README.md",
      'git commit -m "docs: update local setup guide"',
    ],
    createInitialState: () =>
      createBaseState("t-1-2-atomic-commits", "collab-app", {
        files: {
          "login.ts": "export function login() { return true; }\n",
          "auth-fix.ts": "export function verifySession(tok?: string) { return Boolean(tok); }\n",
          "README.md": "# Collab App\nRun `npm run dev` to start.\n",
        },
        modifiedFiles: ["login.ts", "auth-fix.ts", "README.md"],
        commits: [
          {
            hash: "a1b2c3d",
            message: "chore: initial scaffold",
            branch: "main",
            files: ["package.json"],
          },
        ],
      }),
    objectives: [
      {
        id: "inspect-status",
        label: "Inspect modified files (git status)",
        hint: "Run: git status",
        check: (s) => s.checkedStatus,
      },
      {
        id: "feat-commit",
        label: "Commit login.ts as an atomic feat: commit",
        hint: 'Run: git add login.ts, then git commit -m "feat: add login handler"',
        check: (s) =>
          s.commits.some(
            (c) =>
              c.message.startsWith("feat:") && c.files.includes("login.ts") && c.files.length === 1
          ),
      },
      {
        id: "fix-commit",
        label: "Commit auth-fix.ts as an atomic fix: commit",
        hint: 'Run: git add auth-fix.ts, then git commit -m "fix: guard null session token"',
        check: (s) =>
          s.commits.some(
            (c) =>
              c.message.startsWith("fix:") &&
              c.files.includes("auth-fix.ts") &&
              c.files.length === 1
          ),
      },
      {
        id: "docs-commit",
        label: "Commit README.md as an atomic docs: commit",
        hint: 'Run: git add README.md, then git commit -m "docs: update setup guide"',
        check: (s) =>
          s.commits.some(
            (c) =>
              c.message.startsWith("docs:") && c.files.includes("README.md") && c.files.length === 1
          ),
      },
    ],
  },

  "t-2-1-feature-branch-pr": {
    labId: "t-2-1-feature-branch-pr",
    title: "Feature Branch & Structured Pull Request Workflow",
    repoName: "devquest-repo",
    welcomeBanner:
      "Connected to sandbox:~/devquest-repo (main). Never commit directly to main—branch off, commit badge.ts, push, and open a PR.",
    suggestedCommands: [
      "git checkout -b feat/user-badge",
      "git add badge.ts",
      'git commit -m "feat: add user badge component"',
      "git push -u origin feat/user-badge",
      'gh pr create --title "feat: add user badge" --body "Summary & verification notes"',
    ],
    createInitialState: () =>
      createBaseState("t-2-1-feature-branch-pr", "devquest-repo", {
        files: {
          "README.md": "# DEVQUEST Repo\n",
          "badge.ts": "export const Badge = () => 'First Blood';\n",
        },
        modifiedFiles: ["badge.ts"],
        commits: [
          {
            hash: "10f4a2e",
            message: "chore: initial main",
            branch: "main",
            files: ["README.md"],
          },
        ],
      }),
    objectives: [
      {
        id: "feat-branch",
        label: "Create and switch to a feat/ branch",
        hint: "Run: git checkout -b feat/user-badge",
        check: (s) => s.currentBranch.startsWith("feat/"),
      },
      {
        id: "branch-commit",
        label: "Stage and commit badge.ts on the feature branch",
        hint: 'Run: git add badge.ts, then git commit -m "feat: add user badge"',
        check: (s) =>
          s.commits.some((c) => c.branch.startsWith("feat/") && c.files.includes("badge.ts")),
      },
      {
        id: "push-branch",
        label: "Push the feature branch to origin",
        hint: "Run: git push -u origin feat/user-badge",
        check: (s) => s.pushedBranches.some((b) => b.startsWith("feat/")),
      },
      {
        id: "open-pr",
        label: "Open a Pull Request via gh pr create",
        hint: 'Run: gh pr create --title "feat: add user badge" --body "Tested locally"',
        check: (s) => s.pullRequests.some((pr) => pr.headBranch.startsWith("feat/")),
      },
    ],
  },

  "t-2-2-branch-sync": {
    labId: "t-2-2-branch-sync",
    title: "Branch Sync & Clean PR Update Under Parallel Changes",
    repoName: "devquest-repo",
    welcomeBanner:
      "Connected to sandbox:~/devquest-repo (feat/profile-card). Teammates merged 2 commits to origin/main. Fetch, sync, and push cleanly.",
    suggestedCommands: [
      "git fetch origin",
      "git rebase origin/main",
      "git log --oneline",
      "git push",
    ],
    createInitialState: () =>
      createBaseState("t-2-2-branch-sync", "devquest-repo", {
        currentBranch: "feat/profile-card",
        branches: ["main", "feat/profile-card"],
        pushedBranches: ["main"],
        syncedWithOriginMain: false,
        originAheadBy: 2,
        files: {
          "profile-card.ts": "export const ProfileCard = () => 'Card';\n",
        },
        commits: [
          {
            hash: "22b88c1",
            message: "chore: setup app",
            branch: "main",
            files: ["package.json"],
          },
          {
            hash: "89d31f0",
            message: "feat: build profile card",
            branch: "feat/profile-card",
            files: ["profile-card.ts"],
          },
        ],
      }),
    objectives: [
      {
        id: "fetch",
        label: "Fetch latest commits from origin (git fetch origin)",
        hint: "Run: git fetch origin",
        check: (s) => s.fetchedOrigin,
      },
      {
        id: "sync",
        label: "Integrate origin/main (git merge or git rebase origin/main)",
        hint: "Run: git rebase origin/main  (or git merge origin/main)",
        check: (s) => s.syncedWithOriginMain,
      },
      {
        id: "push-synced",
        label: "Push updated feature branch (git push)",
        hint: "Run: git push",
        check: (s) => s.syncedWithOriginMain && s.pushedBranches.includes("feat/profile-card"),
      },
    ],
  },

  "t-3-1-merge-conflict": {
    labId: "t-3-1-merge-conflict",
    title: "Resolve a Multi-File Merge Conflict Without Regressions",
    repoName: "devquest-repo",
    welcomeBanner:
      "Connected to sandbox:~/devquest-repo (main|MERGING). config.ts has merge conflict markers. Inspect, resolve, test, and finish the merge.",
    suggestedCommands: [
      "git status",
      "cat config.ts",
      "resolve config.ts",
      "npm test",
      "git add config.ts",
      'git commit -m "chore: resolve config merge conflict"',
    ],
    resolvedFiles: {
      "config.ts":
        "export const config = {\n  maxUploadMb: 10,\n  rateLimitPerMin: 60,\n  strictCors: true,\n};\n",
    },
    createInitialState: () =>
      createBaseState("t-3-1-merge-conflict", "devquest-repo", {
        mergeInProgress: true,
        conflictedFiles: ["config.ts"],
        files: {
          "config.ts": [
            "export const config = {",
            "<<<<<<< HEAD",
            "  maxUploadMb: 10,",
            "  strictCors: true,",
            "=======",
            "  rateLimitPerMin: 60,",
            "  strictCors: true,",
            ">>>>>>> feat/rate-limit",
            "};",
            "",
          ].join("\n"),
        },
        commits: [
          {
            hash: "5c12a09",
            message: "feat(security): enforce strictCors",
            branch: "main",
            files: ["config.ts"],
          },
        ],
      }),
    objectives: [
      {
        id: "resolve-markers",
        label: "Remove all conflict markers from config.ts (resolve config.ts)",
        hint: "Run: cat config.ts to inspect, then run: resolve config.ts",
        check: (s) => Boolean(s.files["config.ts"]) && !hasConflictMarkers(s.files["config.ts"]!),
      },
      {
        id: "run-tests",
        label: "Run tests after resolving (npm test)",
        hint: "Run: npm test",
        check: (s) => s.testsPassed,
      },
      {
        id: "stage-and-commit",
        label: "Stage config.ts and complete merge commit",
        hint: 'Run: git add config.ts, then git commit -m "chore: resolve config conflict"',
        check: (s) =>
          !s.mergeInProgress &&
          s.conflictedFiles.length === 0 &&
          s.commits.some((c) => c.files.includes("config.ts") && c.hash !== "5c12a09"),
      },
    ],
  },

  "t-3-2-code-review": {
    labId: "t-3-2-code-review",
    title: "Peer Code Review & Feedback Iteration Cycle",
    repoName: "review-repo",
    welcomeBanner:
      "Connected to sandbox:~/review-repo. PR #14 is waiting for review. Inspect its diff, post an actionable review comment, and run tests.",
    suggestedCommands: [
      "gh pr view 14",
      "gh pr diff 14",
      'gh pr review 14 --comment -b "Missing user_id ownership check in UPDATE query"',
      "npm test",
    ],
    createInitialState: () =>
      createBaseState("t-3-2-code-review", "review-repo", {
        files: {
          "routes/profile.ts": "// See PR #14 diff\n",
        },
        pullRequests: [
          {
            number: 14,
            title: "feat: add profile bio update endpoint",
            body: "Allows authenticated users to update their bio.",
            headBranch: "feat/profile-bio",
            baseBranch: "main",
            status: "open",
            diff: [
              "diff --git a/routes/profile.ts b/routes/profile.ts",
              "+ app.patch('/api/profiles/:id', async (req) => {",
              "+   // BUG: trusts req.params.id without checking session.userId === req.params.id",
              "+   await db.query('UPDATE profiles SET bio = $1 WHERE id = $2', [req.body.bio, req.params.id]);",
              "+ });",
            ].join("\n"),
            comments: [],
          },
        ],
      }),
    objectives: [
      {
        id: "inspect-diff",
        label: "Inspect PR #14 diff (gh pr diff 14)",
        hint: "Run: gh pr diff 14",
        check: (s) => s.inspectedPrDiff,
      },
      {
        id: "post-review",
        label: "Post a constructive review comment on PR #14",
        hint: 'Run: gh pr review 14 --comment -b "Add ownership check for session.userId"',
        check: (s) => (s.pullRequests[0]?.comments.length ?? 0) >= 1,
      },
      {
        id: "verify-tests",
        label: "Verify test suite passes (npm test)",
        hint: "Run: npm test",
        check: (s) => s.testsPassed,
      },
    ],
  },

  "t-4-1-issues-ci": {
    labId: "t-4-1-issues-ci",
    title: "Issue Tracking, Kanban Board & PR CI Workflow",
    repoName: "ops-repo",
    welcomeBanner:
      "Connected to sandbox:~/ops-repo (main). Create a tracked issue, add .github/workflows/ci.yml, push, and inspect CI runs.",
    suggestedCommands: [
      'gh issue create --title "Add PR CI quality gate"',
      "mkdir -p .github/workflows",
      'echo "on: pull_request" > .github/workflows/ci.yml',
      "git add .github/workflows/ci.yml",
      'git commit -m "ci: add pull request workflow"',
      "git push",
      "gh run list",
    ],
    createInitialState: () =>
      createBaseState("t-4-1-issues-ci", "ops-repo", {
        files: {
          "package.json": '{\n  "scripts": { "test": "vitest run" }\n}\n',
        },
        commits: [
          {
            hash: "91d4f02",
            message: "chore: base repo",
            branch: "main",
            files: ["package.json"],
          },
        ],
      }),
    objectives: [
      {
        id: "create-issue",
        label: "Create a GitHub Issue (gh issue create ...)",
        hint: 'Run: gh issue create --title "Add PR CI quality gate"',
        check: (s) => s.issues.length >= 1,
      },
      {
        id: "create-ci",
        label: "Create .github/workflows/ci.yml",
        hint: 'Run: mkdir -p .github/workflows && then echo "on: pull_request" > .github/workflows/ci.yml',
        check: (s) => Boolean(s.files[".github/workflows/ci.yml"]?.trim()),
      },
      {
        id: "commit-push-ci",
        label: "Commit and push the CI workflow",
        hint: 'Run: git add .github/workflows/ci.yml, git commit -m "ci: add PR checks", git push',
        check: (s) =>
          s.commits.some((c) => c.files.includes(".github/workflows/ci.yml")) &&
          s.ciRuns.some((r) => r.status === "success"),
      },
      {
        id: "check-ci-run",
        label: "Verify green CI run (gh run list)",
        hint: "Run: gh run list",
        check: (s) => s.checkedCiRuns && s.ciRuns.some((r) => r.status === "success"),
      },
    ],
  },

  "t-4-2-final-hackathon-challenge": {
    labId: "t-4-2-final-hackathon-challenge",
    title: "Final GitHub Hackathon Challenge",
    repoName: "hackathon-mvp",
    welcomeBanner:
      "Connected to sandbox:~/hackathon-mvp (main). Execute the complete sprint workflow: branch, test, commit, push, and open your final PR.",
    suggestedCommands: [
      "git checkout -b feat/mvp-ship",
      "npm test",
      "git add .",
      'git commit -m "feat: ship mvp deliverable"',
      "git push -u origin feat/mvp-ship",
      'gh pr create --title "feat: ship mvp" --body "All checks green"',
    ],
    createInitialState: () =>
      createBaseState("t-4-2-final-hackathon-challenge", "hackathon-mvp", {
        files: {
          "README.md": "# Hackathon MVP\n",
          "src/mvp.ts": "export function launchMvp() { return 'ready'; }\n",
        },
        modifiedFiles: ["src/mvp.ts"],
        commits: [
          {
            hash: "f00d123",
            message: "chore: hackathon kickoff",
            branch: "main",
            files: ["README.md"],
          },
        ],
      }),
    objectives: [
      {
        id: "final-branch",
        label: "Create a feature branch (git checkout -b feat/mvp-ship)",
        hint: "Run: git checkout -b feat/mvp-ship",
        check: (s) => s.currentBranch.startsWith("feat/"),
      },
      {
        id: "final-test",
        label: "Run verification suite (npm test)",
        hint: "Run: npm test",
        check: (s) => s.testsPassed,
      },
      {
        id: "final-commit-push",
        label: "Commit deliverable and push feature branch",
        hint: 'Run: git add ., git commit -m "feat: ship mvp", git push -u origin feat/mvp-ship',
        check: (s) =>
          s.commits.some((c) => c.branch.startsWith("feat/") && c.files.includes("src/mvp.ts")) &&
          s.pushedBranches.some((b) => b.startsWith("feat/")),
      },
      {
        id: "final-pr",
        label: "Open the final Pull Request (gh pr create ...)",
        hint: 'Run: gh pr create --title "feat: ship mvp" --body "Verified"',
        check: (s) => s.pullRequests.some((pr) => pr.headBranch.startsWith("feat/")),
      },
    ],
  },
};

export function getLabDefinition(labId: string): LabDefinition | null {
  return LAB_DEFINITIONS[labId] ?? null;
}

export function getObjectiveProgress(labId: string, state: LabState) {
  const def = LAB_DEFINITIONS[labId];
  if (!def) {
    return { items: [], completedCount: 0, totalCount: 0, allPassed: false };
  }
  const items = def.objectives.map((obj) => ({
    id: obj.id,
    label: obj.label,
    hint: obj.hint,
    completed: obj.check(state),
  }));
  const completedCount = items.filter((item) => item.completed).length;
  return {
    items,
    completedCount,
    totalCount: items.length,
    allPassed: items.length > 0 && completedCount === items.length,
  };
}

export function executeLabCommand(
  state: LabState,
  rawCommand: string
): { nextState: LabState; entries: TerminalEntry[]; clear?: boolean } {
  const trimmed = rawCommand.trim();
  if (!trimmed) {
    return { nextState: state, entries: [] };
  }

  const def = LAB_DEFINITIONS[state.labId];
  if (!def) {
    return {
      nextState: state,
      entries: [{ kind: "stderr", text: `Unknown lab environment: ${state.labId}` }],
    };
  }

  // Deep clone mutable collections
  const next: LabState = {
    ...state,
    branches: [...state.branches],
    pushedBranches: [...state.pushedBranches],
    files: { ...state.files },
    dirs: [...state.dirs],
    modifiedFiles: [...state.modifiedFiles],
    stagedFiles: [...state.stagedFiles],
    conflictedFiles: [...state.conflictedFiles],
    commits: state.commits.map((c) => ({ ...c, files: [...c.files] })),
    pullRequests: state.pullRequests.map((pr) => ({ ...pr, comments: [...pr.comments] })),
    issues: state.issues.map((i) => ({ ...i })),
    ciRuns: state.ciRuns.map((r) => ({ ...r })),
  };

  const tokens = tokenizeCommand(trimmed);
  const cmd = tokens[0] ?? "";

  if (cmd === "clear") {
    return { nextState: next, entries: [], clear: true };
  }

  if (cmd === "help") {
    return {
      nextState: next,
      entries: [
        {
          kind: "info",
          text: [
            "Available commands:",
            '  Shell : ls, ls -la, pwd, cat <file>, touch <file>, mkdir [-p] <dir>, echo "..." > <file>, echo "..." >> <file>, resolve <file>, clear, hint',
            '  Git   : git init, git status, git add <file|.>, git reset <file>, git commit -m "msg", git log [--oneline], git diff, git branch, git checkout -b <name>, git switch -c <name>, git fetch origin, git merge <ref>, git rebase <ref>, git push [-u origin <branch>]',
            '  GitHub: gh pr create --title "..." --body "...", gh pr view [num], gh pr diff [num], gh pr review <num> --comment -b "...", gh issue create --title "...", gh run list',
            "  Tests : npm test",
          ].join("\n"),
        },
      ],
    };
  }

  if (cmd === "hint") {
    const progress = getObjectiveProgress(state.labId, next);
    const pending = progress.items.find((o) => !o.completed);
    return {
      nextState: next,
      entries: [
        {
          kind: "info",
          text: pending
            ? `Next objective: ${pending.label}\nHint: ${pending.hint}`
            : "All objectives complete! Click 'Complete Task & Claim XP' to submit.",
        },
      ],
    };
  }

  if (cmd === "pwd") {
    return {
      nextState: next,
      entries: [{ kind: "stdout", text: `/home/dev/${next.repoName}` }],
    };
  }

  if (cmd === "ls") {
    const showAll = tokens.some((t) => t.startsWith("-") && t.includes("a"));
    const entries = Object.keys(next.files)
      .filter((f) => showAll || !f.startsWith("."))
      .sort();
    if (showAll && next.gitInitialized) {
      entries.unshift(".git");
    }
    return {
      nextState: next,
      entries: [{ kind: "stdout", text: entries.join("  ") || "(empty directory)" }],
    };
  }

  if (cmd === "cat") {
    const target = tokens[1];
    if (!target) {
      return { nextState: next, entries: [{ kind: "stderr", text: "cat: missing file operand" }] };
    }
    if (!(target in next.files)) {
      return {
        nextState: next,
        entries: [{ kind: "stderr", text: `cat: ${target}: No such file or directory` }],
      };
    }
    return { nextState: next, entries: [{ kind: "stdout", text: next.files[target]! }] };
  }

  if (cmd === "mkdir") {
    const target = tokens.filter((t) => !t.startsWith("-"))[1];
    if (!target) {
      return {
        nextState: next,
        entries: [{ kind: "stderr", text: "mkdir: missing operand" }],
      };
    }
    if (!next.dirs.includes(target)) {
      next.dirs.push(target);
    }
    return { nextState: next, entries: [] };
  }

  if (cmd === "touch") {
    const target = tokens[1];
    if (!target) {
      return {
        nextState: next,
        entries: [{ kind: "stderr", text: "touch: missing file operand" }],
      };
    }
    if (!(target in next.files)) {
      next.files[target] = "";
      if (!next.modifiedFiles.includes(target)) next.modifiedFiles.push(target);
    }
    return { nextState: next, entries: [] };
  }

  if (cmd === "cp") {
    const src = tokens[1];
    const dst = tokens[2];
    if (!src || !dst) {
      return {
        nextState: next,
        entries: [{ kind: "stderr", text: "cp: missing file operand" }],
      };
    }
    if (!(src in next.files)) {
      return {
        nextState: next,
        entries: [{ kind: "stderr", text: `cp: cannot stat '${src}': No such file` }],
      };
    }
    next.files[dst] = next.files[src]!;
    if (!next.modifiedFiles.includes(dst)) next.modifiedFiles.push(dst);
    return { nextState: next, entries: [] };
  }

  if (cmd === "rm") {
    const target = tokens.filter((t) => !t.startsWith("-"))[1];
    if (!target || !(target in next.files)) {
      return {
        nextState: next,
        entries: [{ kind: "stderr", text: `rm: cannot remove '${target ?? ""}': No such file` }],
      };
    }
    delete next.files[target];
    next.modifiedFiles = next.modifiedFiles.filter((f) => f !== target);
    next.stagedFiles = next.stagedFiles.filter((f) => f !== target);
    return { nextState: next, entries: [] };
  }

  if (cmd === "echo") {
    const redirectIdx = tokens.findIndex((t) => t === ">" || t === ">>");
    if (redirectIdx !== -1) {
      const op = tokens[redirectIdx];
      const target = tokens[redirectIdx + 1];
      const content = tokens.slice(1, redirectIdx).join(" ");
      if (!target) {
        return {
          nextState: next,
          entries: [{ kind: "stderr", text: "syntax error near unexpected token `newline'" }],
        };
      }
      if (target.includes("/")) {
        const parentDir = target.slice(0, target.lastIndexOf("/"));
        const hasDir = next.dirs.some(
          (d) => d === parentDir || parentDir.startsWith(`${d}/`) || d.startsWith(parentDir)
        );
        if (!hasDir) {
          return {
            nextState: next,
            entries: [
              {
                kind: "stderr",
                text: `bash: ${target}: No such file or directory (try: mkdir -p ${parentDir})`,
              },
            ],
          };
        }
      }
      if (op === ">>") {
        const prev = next.files[target] ?? "";
        next.files[target] = `${prev}${prev && !prev.endsWith("\n") ? "\n" : ""}${content}\n`;
      } else {
        next.files[target] = `${content}\n`;
      }
      if (!next.modifiedFiles.includes(target)) next.modifiedFiles.push(target);
      next.conflictedFiles = next.conflictedFiles.filter((f) => f !== target);
      return { nextState: next, entries: [] };
    }
    return {
      nextState: next,
      entries: [{ kind: "stdout", text: tokens.slice(1).join(" ") }],
    };
  }

  if (cmd === "resolve") {
    const target = tokens[1];
    if (!target || !(target in next.files)) {
      return {
        nextState: next,
        entries: [{ kind: "stderr", text: `resolve: file '${target ?? ""}' not found` }],
      };
    }
    const clean = def.resolvedFiles?.[target];
    if (clean) {
      next.files[target] = clean;
    } else {
      next.files[target] = next.files[target]!.split(/\r?\n/)
        .filter(
          (line) =>
            !line.startsWith("<<<<<<<") &&
            !line.startsWith("=======") &&
            !line.startsWith(">>>>>>>")
        )
        .join("\n");
    }
    next.conflictedFiles = next.conflictedFiles.filter((f) => f !== target);
    if (!next.modifiedFiles.includes(target)) next.modifiedFiles.push(target);
    return {
      nextState: next,
      entries: [
        {
          kind: "success",
          text: `Resolved conflict markers in ${target} while preserving both changes.`,
        },
      ],
    };
  }

  if (cmd === "npm" && tokens[1] === "test") {
    const conflicted = Object.entries(next.files).filter(([, body]) => hasConflictMarkers(body));
    if (conflicted.length > 0) {
      next.testsPassed = false;
      return {
        nextState: next,
        entries: [
          {
            kind: "stderr",
            text: `FAIL: SyntaxError in ${conflicted.map(([f]) => f).join(", ")} — unresolved merge conflict markers detected.`,
          },
        ],
      };
    }
    next.testsPassed = true;
    return {
      nextState: next,
      entries: [
        {
          kind: "success",
          text: "PASS  tests/unit/collab.test.ts (4/4 tests passed)\nTest Suites: 1 passed, 1 total",
        },
      ],
    };
  }

  if (cmd === "git") {
    const sub = tokens[1] ?? "";
    if (sub === "init") {
      if (next.gitInitialized) {
        return {
          nextState: next,
          entries: [{ kind: "stdout", text: "Reinitialized existing Git repository." }],
        };
      }
      next.gitInitialized = true;
      next.currentBranch = "main";
      next.branches = ["main"];
      return {
        nextState: next,
        entries: [
          {
            kind: "stdout",
            text: `Initialized empty Git repository in /home/dev/${next.repoName}/.git/`,
          },
        ],
      };
    }

    if (!next.gitInitialized) {
      return {
        nextState: next,
        entries: [
          {
            kind: "stderr",
            text: "fatal: not a git repository (or any of the parent directories): .git",
          },
        ],
      };
    }

    if (sub === "status") {
      next.checkedStatus = true;
      const lines = [`On branch ${next.currentBranch}`];
      if (next.mergeInProgress) {
        lines.push(
          next.conflictedFiles.length > 0
            ? "You have unmerged paths. Fix conflicts and run 'git add <file>' then 'git commit'."
            : "All conflicts fixed but you are still merging. Run 'git commit' to conclude merge."
        );
      }
      if (next.stagedFiles.length > 0) {
        lines.push("Changes to be committed:");
        for (const f of next.stagedFiles) lines.push(`  staged:   ${f}`);
      }
      if (next.conflictedFiles.length > 0) {
        lines.push("Unmerged paths:");
        for (const f of next.conflictedFiles) lines.push(`  both modified:   ${f}`);
      }
      const unstaged = next.modifiedFiles.filter(
        (f) =>
          !next.stagedFiles.includes(f) &&
          !next.conflictedFiles.includes(f) &&
          !isIgnored(f, next.files)
      );
      if (unstaged.length > 0) {
        lines.push("Changes not staged / Untracked files:");
        for (const f of unstaged) lines.push(`  modified/untracked: ${f}`);
      }
      if (
        next.stagedFiles.length === 0 &&
        unstaged.length === 0 &&
        next.conflictedFiles.length === 0
      ) {
        lines.push("nothing to commit, working tree clean");
      }
      return { nextState: next, entries: [{ kind: "stdout", text: lines.join("\n") }] };
    }

    if (sub === "add") {
      const target = tokens[2];
      if (!target) {
        return {
          nextState: next,
          entries: [{ kind: "stderr", text: "Nothing specified, nothing added." }],
        };
      }
      if (target === "." || target === "-A" || target === "--all") {
        const candidates = Object.keys(next.files).filter(
          (f) =>
            (next.modifiedFiles.includes(f) || !next.commits.some((c) => c.files.includes(f))) &&
            !isIgnored(f, next.files)
        );
        for (const f of candidates) {
          if (next.conflictedFiles.includes(f) && hasConflictMarkers(next.files[f] ?? "")) {
            return {
              nextState: next,
              entries: [
                {
                  kind: "stderr",
                  text: `error: ${f} still contains conflict markers. Resolve it before staging.`,
                },
              ],
            };
          }
          if (!next.stagedFiles.includes(f)) next.stagedFiles.push(f);
        }
        return { nextState: next, entries: [] };
      }

      const fileTargets = tokens.slice(2).filter((t) => !t.startsWith("-"));
      for (const f of fileTargets) {
        if (!(f in next.files)) {
          return {
            nextState: next,
            entries: [{ kind: "stderr", text: `fatal: pathspec '${f}' did not match any files` }],
          };
        }
        if (hasConflictMarkers(next.files[f] ?? "")) {
          return {
            nextState: next,
            entries: [
              {
                kind: "stderr",
                text: `error: ${f} still contains conflict markers. Run 'resolve ${f}' first.`,
              },
            ],
          };
        }
        next.conflictedFiles = next.conflictedFiles.filter((cf) => cf !== f);
        if (!next.stagedFiles.includes(f)) next.stagedFiles.push(f);
      }
      return { nextState: next, entries: [] };
    }

    if (sub === "reset" || sub === "restore") {
      const target = tokens.filter((t) => !t.startsWith("-"))[2];
      if (target) {
        next.stagedFiles = next.stagedFiles.filter((f) => f !== target);
      } else {
        next.stagedFiles = [];
      }
      return { nextState: next, entries: [] };
    }

    if (sub === "commit") {
      const mIdx = tokens.indexOf("-m");
      const noEdit = tokens.includes("--no-edit");
      const message =
        mIdx !== -1
          ? tokens[mIdx + 1]
          : noEdit && next.mergeInProgress
            ? "Merge branch 'feat/rate-limit'"
            : undefined;
      if (!message) {
        return {
          nextState: next,
          entries: [
            {
              kind: "stderr",
              text: 'Aborting commit due to empty commit message. Use: git commit -m "your message"',
            },
          ],
        };
      }
      if (next.conflictedFiles.length > 0) {
        return {
          nextState: next,
          entries: [
            {
              kind: "stderr",
              text: `error: Committing is not possible because you have unmerged files (${next.conflictedFiles.join(", ")}).`,
            },
          ],
        };
      }
      if (next.stagedFiles.length === 0 && !next.mergeInProgress) {
        return {
          nextState: next,
          entries: [
            { kind: "stdout", text: 'nothing staged to commit (use "git add <file>" first)' },
          ],
        };
      }
      const committedFiles = [...next.stagedFiles];
      const hash = makeHash(next.commits.length + 1, message);
      next.commits.push({
        hash,
        message,
        branch: next.currentBranch,
        files: committedFiles,
      });
      next.modifiedFiles = next.modifiedFiles.filter((f) => !committedFiles.includes(f));
      next.stagedFiles = [];
      next.mergeInProgress = false;
      return {
        nextState: next,
        entries: [
          {
            kind: "stdout",
            text: `[${next.currentBranch} ${hash}] ${message}\n ${committedFiles.length} file(s) changed`,
          },
        ],
      };
    }

    if (sub === "log") {
      const lines = [...next.commits].reverse().map((c) => `${c.hash} (${c.branch}) ${c.message}`);
      return {
        nextState: next,
        entries: [
          {
            kind: "stdout",
            text: lines.join("\n") || "fatal: your current branch does not have any commits yet",
          },
        ],
      };
    }

    if (sub === "diff") {
      if (next.conflictedFiles.length > 0) {
        const f = next.conflictedFiles[0]!;
        return { nextState: next, entries: [{ kind: "stdout", text: next.files[f] ?? "" }] };
      }
      return {
        nextState: next,
        entries: [
          {
            kind: "stdout",
            text:
              next.modifiedFiles.length > 0
                ? `Modified: ${next.modifiedFiles.join(", ")}`
                : "No unstaged diff.",
          },
        ],
      };
    }

    if (sub === "branch") {
      const newBranch = tokens[2];
      if (!newBranch) {
        return {
          nextState: next,
          entries: [
            {
              kind: "stdout",
              text: next.branches
                .map((b) => (b === next.currentBranch ? `* ${b}` : `  ${b}`))
                .join("\n"),
            },
          ],
        };
      }
      if (!next.branches.includes(newBranch)) next.branches.push(newBranch);
      return { nextState: next, entries: [] };
    }

    if (sub === "checkout" || sub === "switch") {
      const createFlag = tokens.includes("-b") || tokens.includes("-c");
      const branchName = tokens.filter((t) => !t.startsWith("-"))[2];
      if (!branchName) {
        return {
          nextState: next,
          entries: [{ kind: "stderr", text: `git ${sub}: missing branch name` }],
        };
      }
      if (createFlag) {
        if (!next.branches.includes(branchName)) next.branches.push(branchName);
        next.currentBranch = branchName;
        return {
          nextState: next,
          entries: [{ kind: "stdout", text: `Switched to a new branch '${branchName}'` }],
        };
      }
      if (!next.branches.includes(branchName)) {
        return {
          nextState: next,
          entries: [
            { kind: "stderr", text: `error: pathspec '${branchName}' did not match any branch` },
          ],
        };
      }
      next.currentBranch = branchName;
      return {
        nextState: next,
        entries: [{ kind: "stdout", text: `Switched to branch '${branchName}'` }],
      };
    }

    if (sub === "fetch") {
      next.fetchedOrigin = true;
      return {
        nextState: next,
        entries: [
          {
            kind: "stdout",
            text:
              next.originAheadBy > 0
                ? `From github.com:devquest/${next.repoName}\n   22b88c1..9e7a4b2  main       -> origin/main (${next.originAheadBy} new commits)`
                : `From github.com:devquest/${next.repoName}\n * branch            main       -> FETCH_HEAD`,
          },
        ],
      };
    }

    if (sub === "merge" || sub === "rebase") {
      const ref = tokens[2];
      if (!ref) {
        return {
          nextState: next,
          entries: [{ kind: "stderr", text: `git ${sub}: missing source branch` }],
        };
      }
      if (ref === "origin/main" && next.originAheadBy > 0 && !next.fetchedOrigin) {
        return {
          nextState: next,
          entries: [
            {
              kind: "stderr",
              text: "origin/main is not up to date locally. Run 'git fetch origin' first.",
            },
          ],
        };
      }
      if (ref === "origin/main" || ref === "main") {
        next.syncedWithOriginMain = true;
        if (next.originAheadBy > 0) {
          next.commits.unshift({
            hash: "9e7a4b2",
            message: "chore(main): sync upstream teammate changes",
            branch: "main",
            files: ["README.md"],
          });
          next.originAheadBy = 0;
        }
        return {
          nextState: next,
          entries: [
            {
              kind: "success",
              text:
                sub === "rebase"
                  ? `Successfully rebased and updated refs/heads/${next.currentBranch}.`
                  : `Merge made by the 'ort' strategy into ${next.currentBranch}.`,
            },
          ],
        };
      }
      return {
        nextState: next,
        entries: [{ kind: "stderr", text: `${sub}: ${ref} - not something we can ${sub}` }],
      };
    }

    if (sub === "push") {
      const nonFlags = tokens.slice(2).filter((t) => !t.startsWith("-"));
      const targetBranch = nonFlags[1] ?? next.currentBranch;
      if (!next.pushedBranches.includes(targetBranch)) {
        next.pushedBranches.push(targetBranch);
      }
      if (next.files[".github/workflows/ci.yml"]) {
        next.ciRuns.push({
          id: next.ciRuns.length + 1,
          workflow: "PR Quality Gate (.github/workflows/ci.yml)",
          status: "success",
        });
      }
      return {
        nextState: next,
        entries: [
          {
            kind: "stdout",
            text: `To github.com:devquest/${next.repoName}.git\n * [new/updated]     ${targetBranch} -> ${targetBranch}`,
          },
        ],
      };
    }

    return {
      nextState: next,
      entries: [
        {
          kind: "stderr",
          text: `git: '${sub}' is not a supported subcommand in this lab. Type 'help'.`,
        },
      ],
    };
  }

  if (cmd === "gh") {
    const resource = tokens[1];
    const action = tokens[2];

    if (resource === "pr" && action === "create") {
      if (next.currentBranch === "main") {
        return {
          nextState: next,
          entries: [
            {
              kind: "stderr",
              text: "Cannot create a PR from 'main'. Switch to a feature branch first.",
            },
          ],
        };
      }
      if (!next.pushedBranches.includes(next.currentBranch)) {
        return {
          nextState: next,
          entries: [
            {
              kind: "stderr",
              text: `Branch '${next.currentBranch}' has not been pushed yet. Run 'git push -u origin ${next.currentBranch}' first.`,
            },
          ],
        };
      }
      const titleIdx = tokens.indexOf("--title");
      const bodyIdx = tokens.indexOf("--body");
      const title =
        titleIdx !== -1 ? (tokens[titleIdx + 1] ?? next.currentBranch) : next.currentBranch;
      const body = bodyIdx !== -1 ? (tokens[bodyIdx + 1] ?? "") : "";
      const prNum = next.pullRequests.length + 1;
      next.pullRequests.push({
        number: prNum,
        title,
        body,
        headBranch: next.currentBranch,
        baseBranch: "main",
        status: "open",
        comments: [],
      });
      return {
        nextState: next,
        entries: [
          {
            kind: "success",
            text: `Created Pull Request #${prNum}: ${title}\nhttps://github.com/devquest/${next.repoName}/pull/${prNum}`,
          },
        ],
      };
    }

    if (resource === "pr" && action === "view") {
      const pr = next.pullRequests[0];
      if (!pr) {
        return { nextState: next, entries: [{ kind: "stderr", text: "No pull requests found." }] };
      }
      return {
        nextState: next,
        entries: [
          {
            kind: "stdout",
            text: `PR #${pr.number} [${pr.status}] ${pr.title}\n${pr.headBranch} -> ${pr.baseBranch}\n\n${pr.body}`,
          },
        ],
      };
    }

    if (resource === "pr" && action === "diff") {
      const pr = next.pullRequests[0];
      if (!pr) {
        return { nextState: next, entries: [{ kind: "stderr", text: "No pull requests found." }] };
      }
      next.inspectedPrDiff = true;
      return {
        nextState: next,
        entries: [{ kind: "stdout", text: pr.diff ?? "No diff available." }],
      };
    }

    if (resource === "pr" && (action === "review" || action === "comment")) {
      const pr = next.pullRequests[0];
      if (!pr) {
        return { nextState: next, entries: [{ kind: "stderr", text: "No pull requests found." }] };
      }
      const bIdx = tokens.findIndex((t) => t === "-b" || t === "--body");
      const comment = bIdx !== -1 ? tokens[bIdx + 1] : tokens.slice(4).join(" ");
      if (!comment || !comment.trim()) {
        return {
          nextState: next,
          entries: [{ kind: "stderr", text: 'Provide a review message with -b "your feedback"' }],
        };
      }
      pr.comments.push(comment.trim());
      return {
        nextState: next,
        entries: [
          {
            kind: "success",
            text: `Posted review comment on PR #${pr.number}: "${comment.trim()}"`,
          },
        ],
      };
    }

    if (resource === "issue" && action === "create") {
      const tIdx = tokens.findIndex((t) => t === "--title" || t === "-t");
      const title = tIdx !== -1 ? tokens[tIdx + 1] : tokens.slice(3).join(" ");
      if (!title || !title.trim()) {
        return {
          nextState: next,
          entries: [{ kind: "stderr", text: 'Provide an issue title with --title "..."' }],
        };
      }
      const num = next.issues.length + 1;
      next.issues.push({ number: num, title: title.trim() });
      return {
        nextState: next,
        entries: [
          {
            kind: "success",
            text: `Created Issue #${num}: ${title.trim()}\nhttps://github.com/devquest/${next.repoName}/issues/${num}`,
          },
        ],
      };
    }

    if (resource === "run" && (action === "list" || action === "watch")) {
      next.checkedCiRuns = true;
      if (next.ciRuns.length === 0) {
        return {
          nextState: next,
          entries: [
            {
              kind: "stdout",
              text: "No workflow runs triggered yet. Push .github/workflows/ci.yml first.",
            },
          ],
        };
      }
      return {
        nextState: next,
        entries: [
          {
            kind: "success",
            text: next.ciRuns
              .map((r) => `#${r.id}  ${r.status.toUpperCase()}  ${r.workflow}`)
              .join("\n"),
          },
        ],
      };
    }
  }

  return {
    nextState: next,
    entries: [
      {
        kind: "stderr",
        text: `bash: ${cmd}: command not found in lab sandbox. Type 'help' for supported commands.`,
      },
    ],
  };
}

export function evaluateTerminalLab(labId: string, commands: string[]) {
  const def = getLabDefinition(labId);
  if (!def) {
    return null;
  }
  let state = def.createInitialState();
  for (const command of commands) {
    state = executeLabCommand(state, command).nextState;
  }
  const progress = getObjectiveProgress(labId, state);
  return {
    state,
    ...progress,
  };
}
