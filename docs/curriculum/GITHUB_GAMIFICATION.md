# Collaborative Engineering / GitHub — Gamification & Progression

All rewards use the Phase 2 immutable `xp_ledger`, atomic `challenge_winners` First Blood, and `achievements` tables ([GAMIFICATION_ENGINE.md](../GAMIFICATION_ENGINE.md)).

## 1. XP Breakdown

| Item | Base XP | First Blood Bonus | First Blood Eligible? | Rationale |
| :--- | ---: | ---: | :--- | :--- |
| **Orientation**: Practice Task | 25 | 0 | No | Low-friction onboarding reward; not a competitive race |
| **T-1.1**: Starter Repo Hygiene | 50 | 0 | No | Foundational setup; avoid rushing `.gitignore` |
| **T-1.2**: Atomic Conventional Commits | 60 | 0 | No | Encourages careful staging over speed |
| **T-2.1**: Feature Branch & PR | 75 | +25 | **Yes** | First competitive workflow milestone |
| **T-2.2**: Branch Sync & Rebase | 80 | 0 | No | Accuracy-focused history hygiene |
| **T-3.1**: Multi-File Merge Conflict | 100 | +35 | **Yes** | High-value practical debugging milestone |
| **T-3.2**: Peer Code Review Cycle | 100 | 0 | No | Depends on peer turnaround; shouldn't penalize speed |
| **T-4.1**: Issues, Board & CI Workflow | 120 | +40 | **Yes** | Full team-ops setup milestone |
| **T-4.2**: Final Hackathon Challenge | 250 | +75 | **Yes** | Capstone team simulation |
| **Total GitHub Domain Tasks** | **835 XP** | **up to +175 XP** | 4 tasks | Balanced curve: Level 1 (110) -> L2 (155) -> L3 (200) -> L4 (370) |

### Subtask Reward Policy
- **Recommendation**: Do **not** award XP for individual `step_completions` toggles. Subtask checklists are student-toggled self-tracking aids; awarding XP per checkbox invites meaningless click-farming. Award XP strictly upon verified task completion (`evaluate_submission()`).

## 2. Achievements (Domain & Level Milestones)

Configured as rows in `achievements` (`event_type = 'achievement_bonus'`):

| Slug | Title | Trigger (`rule_type`) | Bonus XP |
| :--- | :--- | :--- | ---: |
| `first-commit-hygiene` | **Clean Slate** | Complete Level 1 (`repo-foundations`) | +25 XP |
| `pr-navigator` | **PR Navigator** | Complete Level 2 (`branching-and-prs`) | +35 XP |
| `conflict-surgeon` | **Conflict Surgeon** | Complete Level 3 (`conflicts-and-reviews`) | +50 XP |
| `github-hackathon-ready` | **Hackathon Ready: GitHub** | Complete all 4 levels + `T-4.2` | +100 XP |
| `first-blood-hunter` | **First Blood** | Claim `>= 1` `challenge_winners` (`first_blood`) | +25 XP |

**Maximum Deterministic GitHub Domain Total** (excluding First Blood): `835 (tasks) + 210 (level/domain achievements) = 1,045 XP`.
