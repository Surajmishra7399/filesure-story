# A company’s story

[Read the live report on Vercel](https://filesure-story-psi.vercel.app/) · [GitHub Pages mirror](https://surajmishra7399.github.io/filesure-story/) · [Original filings](docs/filings.json)

[Review prompts and test evidence](review/README.md) includes the phone chart before and after a missed warning label was fixed.

Tarangini Packaging Private Limited started with ₹1 lakh in capital. It lost ₹3.10 lakh in its first reporting year and earned ₹1.02 crore on ₹11.25 crore of revenue in 2024–25. The company and figures are fictional.

## Explore the report

- Select Revenue or Profit to hide a series and rescale the chart. Hover, tap or focus a year for the underlying numbers. The table button shows full rupees.
- Open **Data notes** for the seven checks behind the chart. The striped band marks missing accounts. An amber ring and dashed lines identify a reported value that needs verification.
- Expand a year to see each event, filing date and ID. Choose **View filing** for its original JSON. **Source data** also shows the unmodified input and accepts a replacement file locally.
- **Print report** prints the financial table, the current timeline and the data notes.

## What the filings support

| Source | Treatment |
| --- | --- |
| S1014, S1042, S1204 | Convert rupees, lakhs and crores to integer rupees using factors of 1, 100,000 and 10,000,000. Preserve losses. Round only for compact display after converting to rupees. |
| S1081 | Read `29/10/2019` as 29 October. The ISO copy has the same ID and equivalent contents, so count it once. Keep both rows in source data. |
| S1129 | Although filed in January 2021, the accounts cover 2019–20. Explicit fiscal years take precedence. Dated events without a year follow April–March. |
| S1130 and S1131 | Show both director changes on 2 December 2020. No accounts were supplied for 2020–21. Break the graph here and leave financial cells empty with a dash. |
| S1166 and S1171 | Use the later, explicitly revised accounts for 2021–22. ₹412.9 lakh becomes ₹4,12,90,000 in the table and ₹4.13 Cr in the chart. Retain S1166 for comparison. |
| S1190 and S1102 | The same lender and amount occur in a repayment before registration. Without a loan identifier, it is impossible to establish that these refer to the same facility. Keep the dates, flag the conflict and draw no conclusion about the balance. |
| S1239 | The filing says ₹8.91 lakh revenue and ₹0.77 lakh profit. Both adjacent revenue values exceed that revenue by over 10×. Preserve the unit, flag it and avoid giving a misleading growth rate on either side. An unusual change alone cannot prove an error. |

19 rows produce 18 distinct included filings over nine financial years. Eight years have selected accounts. Net margin is profit divided by positive revenue. Loss-to-profit transitions are stated in words.

## Run and test

Use Node.js 22 or newer. The site is static. No build, API keys or package installation are needed for the preview or the data tests.

```sh
npm start
# http://127.0.0.1:4190/
npm test
```

For browser checks, install development dependencies and a Chromium browser.

```sh
npm ci
npx playwright install chromium
npm run test:browser
npm run test:browser -- --live
```

The default browser test serves the checked-out files through Playwright request interception. The live variant checks the public deployment. Both use generated test streams for the recorder without accessing hardware. Set `BROWSER_CHANNEL` to `msedge` to use an installed Edge browser instead. Run `npm run format` to format source files.

## Design and implementation

Vercel serves a static deployment of [docs](docs). GitHub Pages mirrors that directory from the main branch. After changing the site, redeploy the contents of `docs` to Vercel separately. The application runs entirely in the browser. There is no server-side processing, analytics, external font request or AI inference at runtime.

1. [model.js](docs/model.js) validates rows, groups duplicate IDs, sorts dates, resolves revisions, builds a continuous range of fiscal years and attaches data notes.
2. [story.js](docs/story.js) produces deterministic headlines and summaries from the selected accounts and events.
3. [chart.js](docs/chart.js) uses those same accounts for SVG points, accessible focus targets and the exact-value table. The chart redraws on container resize.
4. [app.js](docs/app.js) handles file input, filters, source dialogs, native expandable timelines and print. The original JSON stays separate from computed records.

The importer expects a company name and a filings array matching the [sample](docs/filings.json). Limits are 2 MB and 10,000 rows. The report skips malformed records with a note. Conflicting copies of an ID are excluded. If multiple accounts have no clear later revision, the year remains unresolved. An empty or unusable replacement leaves the current report in place. Very long series are easier to audit in the table than in the compact chart.

[Data tests](tests/model.test.js) assert all supplied financial figures, date handling, duplicate and revision rules, missing data, contradictory loans, loss signs, disputed units and failure cases. [Browser tests](tests/browser.cjs) exercise seven viewport widths, interactions, replacement data and simulated recording.

The optional [walkthrough recorder](https://filesure-story-psi.vercel.app/record.html) embeds the live report in a separate page. It asks for camera, microphone and tab sharing only on user action. It creates a local video for review and download. It has no upload endpoint.

Inter is self-hosted under the [SIL Open Font License](docs/inter-license.txt). The packaging illustration and icons are SVGs drawn for this project.
