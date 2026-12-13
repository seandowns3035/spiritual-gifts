# Spiritual Gifts Self-Assessment

Radiant Church's Spiritual Gifts Self-Assessment as a web tool, hosted on Vercel. Results are written straight to the person's **Spiritual Gifts** tab in Planning Center People. No form submission and no verification email are involved.

## The assessment

- `index.html`, `assets/styles.css`, `assets/app.js`: the phone-friendly assessment. It has an intro, then 57 statements across 6 pages, then the results.
- `assets/data.js`: the statements and gift descriptions, taken from the printed handout. Statement *i* scores gift *i* % 19, so each gift has three statements and scores 0–12.
- Top gifts are ranked by total. Ties go to the gift with the higher score on its third statement (what others have seen), then to handout order.
- Answers are kept on the person's device as they go, so they can close the app and pick up where they left off.
- Fonts: Helvetica, the Radiant print guide's stand-in for Proxima Nova. The licensed font files are not in this public repo.

## How saving works

`POST /api/submit` (see `api/submit.js`):

1. Finds people in Planning Center whose email matches exactly.
2. Keeps only the ones whose last name matches and whose first name, given name or nickname matches.
3. If exactly one person is left, replaces their answers in four custom fields:
   - Top Spiritual Gifts (checkboxes)
   - Gift I Want To Pursue (dropdown)
   - Gifts Assessment Date
   - Gift Scores (all totals as text)
4. Otherwise nothing is saved. The response gives the reason: `no_match`, `name_mismatch` or `multiple_matches`.

Add `?dryRun=1` to check the match without writing anything.

## Setup on Vercel

Set these environment variables in Vercel (Project → Settings → Environment Variables). Never put them in code or in chat.

| Name | Value |
| --- | --- |
| `PCO_APP_ID` | The Application ID of a Planning Center Personal Access Token |
| `PCO_SECRET` | The Secret of that token |

The token's user needs People access with permission to edit the Spiritual Gifts tab's custom fields. Planning Center records that user as the one who made the change in each person's history.

## Field IDs

The custom field IDs are in `lib/config.js`. If the fields are ever rebuilt in Planning Center, update them there.
