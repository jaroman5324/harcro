# The Harcrolanditzson-Rombenheiness Football Pool

The family bowl pool site, 1974-75 to 2026-27: every recap that survives, every pick we could read, champions, records, players and the history.

Site address: https://jaroman5324.github.io/harcro/

## Updating the 2026-27 standings

The 2026-27 page and the home page work out the standings themselves from the recap spreadsheet in the `live` folder. To update them:

1. Save the latest recap sheet as **2026-27_Recap_Sheet.xlsx** (exactly that name). Keep the "Master - calculated" tab as it is: the site reads the WIN column and each player's picks from it.
2. On GitHub, open the **live** folder in this repository, then choose **Add file → Upload files**.
3. Drag the spreadsheet in, then click **Commit changes**. It replaces the old copy.

The site updates within a minute or two. Refresh the page to see it.

### Or keep it in Google Sheets

If the recap lives in Google Sheets instead, the site can read it directly, with no uploading:

1. In Google Sheets, choose **File → Share → Publish to web**.
2. Pick the **Master - calculated** tab and **Comma-separated values (.csv)**, then click **Publish** and copy the link.
3. In this repository, open `live/config.json`, click the pencil to edit, paste the link between the quotes after `"google_sheet_csv":`, and commit.

From then on the standings follow the Google Sheet. If the Google Sheet can't be reached, the site falls back to the spreadsheet in the `live` folder.

## What's where

- `index.html`, `seasons.html`, `season-YYYY-YY.html`, `history.html`, `records.html`, `players.html`, `search.html`, `memory.html`: the pages.
- `recaps/`: the original recap files (PDFs and spreadsheets). Contact details in the 1992 and 2015 letters are blacked out.
- `scans/`: the recap images shown on each season page.
- `data/picks.json`: every pick, used by the search page.
- `live/`: the 2026-27 recap sheet and its settings.
- `assets/`: styles, scripts and pictures.

The pages are generated from the family's transcribed data, so ask Claude to rebuild them when there are new photos, a found recap, or a correction.
