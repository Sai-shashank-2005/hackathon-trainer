# DEVQUEST — Accessibility & Usability Standard (WCAG 2.2 AA)

## 1. Semantic Structure & Navigation

- **Landmarks**: Every page uses `<header>`, `<nav aria-label="Primary">`, `<main id="main-content">`, and `<aside>` where appropriate.
- **Skip Link**: First focusable element on every page is `"Skip to main content"` (`#main-content`), visible on `:focus-visible`.
- **Heading Hierarchy**: Single `<h1>` per page, sequential `<h2>` -> `<h3>` without skipped levels.

## 2. Keyboard & Focus Management

- All interactive controls (buttons, tabs, accordions, subtask checkboxes, dropdowns, modals) are operable via `Tab`, `Shift+Tab`, `Enter`, `Space`, `Escape`, and arrow keys.
- **Visible Focus**: Never remove `outline`; enforce `:focus-visible` (`2px solid #1C294B`, `2px` offset) across all interactive elements.
- **Modal/Drawer Focus**: Trap focus inside open dialogs and restore focus to the triggering element on close.

## 3. Color Contrast & Non-Color Indicators

- **Text Contrast**: Normal text `>= 4.5:1`, large text/UI components `>= 3:1` (enforced via refined `#C85A00` primary CTA on `#FFFFFF` and `#1C294B` on `#F58C2C`/`#F7F1E7`).
- **Status Independence**: Never convey state by color alone—every badge, status pill, and form error pairs color with an icon and explicit text label (`Approved`, `Locked`, `First Blood`).

## 4. Forms, Gamification & Reduced Motion

- **Accessible Forms**: Explicit `<label htmlFor>`, `aria-invalid="true"`, `aria-describedby` linking error text, and `aria-live="assertive"` error summaries on failed submission.
- **Gamification A11y**:
  - `ProgressBar` uses `role="progressbar"` with `aria-valuenow`, `aria-valuemin="0"`, `aria-valuemax`, and `aria-label`.
  - XP badges and First Blood indicators include clear screen-reader text (e.g., `aria-label="75 XP reward, First Blood bonus 25 XP available"`).
  - Live XP/notification toasts use `aria-live="polite"`.
- **Reduced Motion**: Wrap all non-essential transitions and XP pulse animations in `@media (prefers-reduced-motion: reduce)` (`motion-reduce:transition-none motion-reduce:animate-none`).
