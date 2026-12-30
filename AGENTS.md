@'
# Codex UI/UX Polish Rules (ui/v3-polish)

- Ignore any previous visual design, spacing, layout, card-style, or button-placement rules in CLAUDE.md or older docs. You are free to redesign the popup and full browser-tab UI from scratch.
- Follow DESIGN.md for new UI and interaction patterns.
- Strictly keep these engineering constraints:
  - Zero `innerHTML`
  - Zero PDF libraries
  - Zero build step (Manifest V3 Vanilla HTML/CSS/JS)
  - Preserve existing logic, IDs/hooks used by tests, and v3.0.0 feature labels (`Midterm exam`, `Final exam`, `Tentative exam`, `Print`, `Download PNG`, `Download HTML`, `Download PDF`, `Visual grid`, `Table / list`, `Academic calendar`, `Advising sheet`, `Check UCAM for changes`)
- Do NOT edit `README.md`, `website/`, or `assets/img/`.
- Do NOT commit, push, or open a PR. Leave changes uncommitted for review.
- Verify with `node --test`.
'@ | Set-Content -Path D:\uiu-course-decoder\AGENTS.md -Encoding utf8