# DEVQUEST — Responsive Design Architecture

DEVQUEST adapts layout structure, navigation, and interaction density per breakpoint rather than shrinking desktop views.

## 1. Breakpoint Strategy

| Tier | Width | Navigation Shell | Grid Columns |
| :--- | :--- | :--- | :--- |
| **Mobile** | `< 768px` | Compact Top Bar + Fixed Bottom Nav (4 items + `More` sheet) | 1 column (`16px` padding) |
| **Tablet** | `768px – 1023px` | Collapsible Drawer Sidebar + Top Bar | 2 columns (`20px` gutters) |
| **Laptop** | `1024px – 1279px` | Persistent `220px` Sidebar + Top Bar | 12-col grid (`24px` gutters) |
| **Desktop** | `>= 1280px` | Persistent `240px` Sidebar + Top Bar (`max-w-7xl` content) | 12-col grid (`24px` gutters) |

## 2. Key Screen Adaptations

1. **Student Dashboard**:
   - *Desktop/Laptop*: 3-card KPI strip on top + 8/4 split (`Continue Learning` & `Active Missions` left; `Domain Progress`, `Leaderboard Preview`, `Announcements` right).
   - *Mobile*: `Continue Learning` hero **first** (above KPIs), horizontal scrollable KPI pills, stacked Domain Progress & Leaderboard preview.
2. **Content Card Reader**:
   - *All sizes*: Centered `max-w-[68ch]` reading column; horizontal scroll inside code blocks (`overflow-x-auto`) so long Git commands never break page width.
   - *Mobile*: Sticky bottom bar with `Mark as Read` and `Next ->` buttons.
3. **Task Workspace (`/tasks/[taskId]`)**:
   - *Desktop/Laptop*: 7/5 split with sticky right-hand Submission Panel.
   - *Mobile/Tablet*: Segmented Tab switcher at top (`Instructions & Steps` | `Submit & Feedback`) so students don't scroll past 800px of instructions to reach the submit button.
4. **Leaderboard**:
   - *Desktop/Tablet*: Full table (Rank, Student, Cohort, Tasks, First Bloods, XP).
   - *Mobile*: Compact 3-data-point rows (Rank + Avatar/Name + XP) with pinned self-rank bar at bottom.
5. **Notifications**:
   - *Desktop*: Bell popover (`380px` wide) + `/notifications` page.
   - *Mobile*: Bell navigates directly to `/notifications` full-screen view.
6. **Admin Tables & Submission Review Queue**:
   - *Desktop/Laptop*: `/admin/submissions` uses 4/8 master-detail split; `/admin/students` uses full `DataTable` + slide-over detail drawer.
   - *Mobile/Tablet*: `/admin/submissions` uses master-list -> full-screen detail push with `<- Back to Queue` header; wide tables collapse secondary columns into row cards.
