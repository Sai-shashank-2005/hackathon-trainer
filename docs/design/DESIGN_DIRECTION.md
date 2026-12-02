# DEVQUEST — Design Direction

## 1. Aesthetic & Experience Philosophy

DEVQUEST blends **developer-grade SaaS clarity** (inspired by Linear, Vercel, and GitHub) with **purposeful gamified progression**—clean information hierarchy, crisp monospace accents for technical artifacts, and restrained celebratory feedback for XP, First Blood, and achievements.

### Core Design Principles
1. **Clarity Over Decoration**: Prioritize scannable task instructions, clear status badges, and fast keyboard-friendly workflows.
2. **Restrained Gamification**: Progress bars, XP pills, and First Blood badges reinforce real engineering milestones without arcade clutter, excessive gradients, or heavy glassmorphism.
3. **Developer-Native Typography**: Pair a crisp geometric/humanist sans (`Inter` / `Plus Jakarta Sans`) with a monospace font (`JetBrains Mono`) for Git commands, commit SHAs, branch names, and XP counters (`tabular-nums`).
4. **Dynamic Domain Agnosticism**: UI components render arbitrary `domains`, `levels`, `content_cards`, and `tasks` from PostgreSQL—zero GitHub-specific UI hardcoding in core layouts.

### Anti-Patterns Avoided
- Generic LMS card grids with identical visual weight.
- Neon/rainbow gradients, heavy blur/glassmorphism, or confetti on trivial clicks.
- Overcrowded admin dashboards; instead, use role-scoped navigation and focused task queues.

---

## 2. Reference Palette Evaluation & Accessibility Refinement

Evaluating the temporary reference palette (`Navy #1C294B`, `Warm Sand #EAD7BB`, `Orange #F58C2C`):

| Reference Color | Strength | Accessibility / Contrast Finding | Refined Usage Rule |
| :--- | :--- | :--- | :--- |
| **Navy `#1C294B`** | Authoritative, technical, high contrast on light surfaces (`>13:1` on `#FFFFFF`) | Excellent | Primary ink, dark navigation/sidebar surface, primary headings, and dark-on-light contrast anchor |
| **Warm Sand `#EAD7BB`** | Warm, approachable contrast against clinical SaaS blues | Too light on `#FFFFFF` (`~1.4:1`) for text or thin borders | Use as subtle tinted surface (`#F7F1E7` / `#EAD7BB`) **with `#1C294B` ink** (`~10:1` contrast) for highlight banners and coming-soon accents |
| **Orange `#F58C2C`** | Energetic action & XP/First Blood accent | White text `#FFFFFF` on `#F58C2C` is only `~2.35:1` (**fails WCAG 2.2 AA `4.5:1`**) | **Option 1**: Pair `#F58C2C` fill with `#1C294B` Navy text (`~6.1:1`, passes AA). **Option 2**: Use darkened `#C85A00` for white-text primary buttons (`~4.6:1`) and reserve `#F58C2C` for icons, progress fills, and dark-surface accents |

**Verdict**: Retain the Navy + Warm Sand + Orange identity with semantic neutral surfaces (`#F8FAFC`, `#FFFFFF`, `#E2E8F0`) and the `#1C294B`-on-`#F58C2C` / `#C85A00`-on-`#FFFFFF` contrast safeguards. Final brand sign-off remains an open design decision.
