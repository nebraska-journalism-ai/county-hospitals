# County hospitals

What hospitals does each Nebraska county have? A single-page app for local newsrooms, built on the monthly Nebraska DHHS hospital roster.

**Use it:** https://nebraska-journalism-ai.github.io/county-hospitals/

## What it shows

- Hospitals, licensed beds and the change since the last roster for every county, including the counties with none
- How many are critical access hospitals and how many have swing beds
- Each county's hospitals with their type, beds and licensee
- Hospitals that opened or left the roster
- Statewide counts by kind of hospital, including rural emergency hospitals

Everything you see can be downloaded as a CSV.

## How it works

Plain HTML, CSS and JavaScript with no build step. The app reads `data/latest.csv` and `data/previous.csv`, the two newest rosters. A workflow (`.github/workflows/refresh-data.yml`) runs on the 17th of each month, a day after [dhhs-hospitals](https://github.com/nebraska-journalism-ai/dhhs-hospitals) collects the new roster, copies the two newest snapshots here, checks them and commits them. You can also run it by hand from the Actions tab.

## Notes on the data

- Rural emergency hospitals (license type HOSP-REH, license numbers like REH0001) are kept apart from rehabilitation hospitals (REH HOSP). Snapshots parsed before December 2026 filed both as REH HOSP; the app still recognizes those.
- Each hospital's clinics, outpatient centers and other sites come from the roster's BRANCH/EXTENSION/OFFSITE lines, joined with ` | ` in `branch_extension`. The state's PDF cuts long names and addresses short.
- If a hospital's total bed count is ever blank, the app counts it as zero and marks it, rather than guessing.

Part of the [Nebraska Journalism AI Workshop](https://nebraska-journalism-ai.github.io/).
