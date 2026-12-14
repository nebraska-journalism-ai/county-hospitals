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

## Known gaps in the parsed data

- Five hospitals, including Bryan Medical Center, have a blank total bed count. They count as zero in totals.
- The two rural emergency hospitals (license type HOSP-REH, license numbers REH0001 and REH0002) are filed as rehabilitation hospitals and lose their names and license numbers. The app labels them correctly but can't show their names.
- Only the last branch or outpatient location of each hospital is kept, so the app doesn't show branch locations.

All three come from the parser in dhhs-hospitals and are worth fixing there.

Part of the [Nebraska Journalism AI Workshop](https://nebraska-journalism-ai.github.io/).
