#!/usr/bin/env bash
# Keeps one open issue about the academic calendar, used by .github/workflows/update-calendars.yml.
# REPORT: file with the problems, empty when there are none. FAILED: "true" when a step before this one failed. OWNER: who is told.
set -euo pipefail

label=academic-calendar
touch "$REPORT"
if [ "$FAILED" = true ]; then
  printf '\nThe daily calendar update stopped with an error and published nothing. Open **Actions → Update academic calendars** and look at the last run.\n' >> "$REPORT"
fi
issue=$(gh issue list --label "$label" --state open --limit 1 --json number --jq '.[].number')

if [ ! -s "$REPORT" ]; then
  if [ -n "$issue" ]; then gh issue close "$issue" --comment "Solved. The last check had nothing to report."; fi
elif [ -z "$issue" ]; then
  gh label create "$label" --description "The daily check of UIU's academic calendar" --color A8492C --force
  gh issue create --title "The academic calendar needs a look" --label "$label" --assignee "$OWNER" --body-file "$REPORT"
elif [ "$(gh issue view "$issue" --json body --jq .body | tr -d '\r')" != "$(cat "$REPORT")" ]; then
  # A comment sends a notification, an edit does not.
  gh issue edit "$issue" --body-file "$REPORT"
  gh issue comment "$issue" --body "The problem changed. The text above shows what is wrong now."
fi
