# DEVQUEST Orientation — Platform Onboarding Design

> **Purpose**: Teach first-time students how to navigate and succeed on DEVQUEST before entering technical domains.  
> **Not a programming course**: Zero coding prerequisites; estimated total time **10–15 minutes**.

---

## 1. Architectural Representation Decision

**Decision**: Represent DEVQUEST Orientation as a **dedicated `/onboarding` experience backed by an `is_onboarding` flag**, rather than exposing it as an ordinary technical domain in `/domains`.

| Approach | Pros | Cons | Verdict |
| :--- | :--- | :--- | :--- |
| Ordinary `published` domain in `/domains` | Zero schema change | Clutters the technical catalogue alongside GitHub/Frontend/Backend; confuses repeat visitors | **Rejected** |
| Hardcoded frontend wizard only | Doesn't touch `domains` | Cannot reuse `tasks`, `submissions`, `xp_ledger`, or admin editing for the practice task | **Rejected** |
| **Dedicated `/onboarding` route + `is_onboarding` flag (Recommended)** | Keeps `/domains` strictly technical while reusing `tasks`, `submissions`, and `xp_ledger` for the First Practice Task | Requires 2 tiny additive columns (see Proposed Architecture Change below) | **Accepted** |

### Proposed Minor Architecture Addition (for Phase 4 Implementation)
To support this cleanly without altering core Phase 2 module boundaries:
1. Add `onboarding_completed_at timestamptz NULL` to `public.profiles`.
2. Add `is_onboarding boolean NOT NULL DEFAULT false` to `public.domains` (student `/domains` queries filter `WHERE is_onboarding = false`; `/onboarding` loads `WHERE is_onboarding = true`).

---

## 2. Student Onboarding Journey

```text
Registration / Invite Activation
   │
   ▼ (profiles.onboarding_completed_at IS NULL)
1. Welcome & Platform Overview (Mandatory, ~2 min)
   │
   ▼
2. Interactive System Walkthrough (Mandatory, ~4 min)
   │  (Dashboard, Domains/Levels, Content Cards vs Tasks, XP & First Blood, Leaderboards, Notifications)
   ▼
3. First Practice Task: "Complete Your DEVQUEST Setup" (Mandatory, ~5 min)
   │  (Subtasks + Evidence Submission + Auto-Evaluation + First 25 XP)
   ▼
4. Optional Exploration (Optional, ~3 min)
   │  (Join active Cohort/Competition, customize Notification Preferences, tour Leaderboard)
   ▼
Technical Learning Domains (/domains/github)
```

---

## 3. Step-by-Step Orientation Curriculum

### Step 1: Welcome to DEVQUEST (Mandatory — 2 min)
- **What DEVQUEST Is**: A gamified engineering & hackathon training ground where you build real-world habits—not passive video watching.
- **How Progression Works**:
  - **Domains** group major engineering disciplines (`Collaborative Engineering / GitHub` is live now; 7 more domains are marked `Coming Soon`).
  - **Levels** unlock sequentially or by domain XP.
  - **Content Cards** teach concepts and commands (mark them read to track your study).
  - **Tasks & Subtasks** test practical execution and award XP.

### Step 2: Platform Mechanics Tour (Mandatory — 4 min)
Concise interactive cards covering the exact UI surfaces from [USER_FLOWS.md](../USER_FLOWS.md):
1. **Student Dashboard (`/dashboard`)**: Your command center—next recommended task, current XP, weekly rank, streak, and recent mentor feedback.
2. **Evidence & Evaluation**: Tasks are verified either **automatically** (instant XP) or by a **Mentor/Evaluator** (GitHub links/attachments reviewed in `/admin/submissions`, with written feedback).
3. **XP, First Blood & Leaderboards**:
   - Every approved task awards **Base XP** (once per task—no duplicate farming).
   - **First Blood**: The first student with a valid approved submission on an eligible task wins a bonus XP badge.
   - **Leaderboards**: Compete on **Global XP**, **Weekly XP** (resets every Monday `00:00 UTC`), and **Domain XP**.
4. **Announcements, Notifications & Competitions**: Check the notification bell for review results and new tasks; join timed **Competitions** for bonus standings.

### Step 3: First Practice Task — *"Complete Your DEVQUEST Setup"* (Mandatory — 5 min)
A real `reading` / `url_and_notes` micro-task using the standard `tasks` -> `submissions` -> `xp_ledger` pipeline so students experience the full submission loop before starting GitHub:
- **Subtasks (`task_steps`)**:
  1. *(Required)* Set your `username` and `github_handle` on `/profile`.
  2. *(Required)* Review your notification settings on `/profile` (`notification_preferences`).
  3. *(Required)* Open `/domains` and locate the **Collaborative Engineering / GitHub** domain.
- **Submission**: `submission_format = 'text'` — submit a 1–2 sentence introduction (your hackathon goal for this cohort).
- **Evaluation**: `evaluation_mode = 'auto'` (non-empty text >= 20 chars + all required steps checked).
- **Reward**: **25 XP** (`is_first_blood_eligible = false`), marks `profiles.onboarding_completed_at = now()`, and unlocks `/domains/github`.

### Step 4: Optional Next Steps (Optional — 3 min)
- Tour `/leaderboard` to see current cohort standings.
- Check `/competitions` for any upcoming sprint.
- Jump directly into **Level 1** of **Collaborative Engineering / GitHub**.

---

## 4. Mandatory vs. Optional Summary

| Step | Classification | Gate Behavior |
| :--- | :--- | :--- |
| Step 1: Welcome & Core Concepts | **Mandatory** | Must view before First Practice Task |
| Step 2: Platform Mechanics Tour | **Mandatory** | Interactive 4-card walkthrough |
| Step 3: First Practice Task (25 XP) | **Mandatory** | Sets `onboarding_completed_at`; required before submitting technical domain tasks |
| Step 4: Leaderboard & Competitions Tour | **Optional** | Skippable; accessible anytime from sidebar |
