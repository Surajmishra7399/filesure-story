# Review prompts and evidence

These are AI-authored examples for repeating the review. The results come from tests run against this project. The examples are separate from the conversation history.

## 1. Challenge a plausible correction

> Audit filing S1239 as if you were checking an investment memo. Separate what the filing states from what you infer. Show revenue and profit in integer rupees. On a copy of the fixture, change only the unit to crores and rerun the calculation. Identify which displayed numbers and warnings should change. Fail the review if the original file changes or if a growth claim depends on an unverified correction.

| Case | Revenue | Profit | FY 2024–25 revenue growth |
| --- | ---: | ---: | --- |
| As filed in lakhs | ₹8,91,000 | ₹77,000 | Suppressed |
| Hypothetical copy in crores | ₹8,91,00,000 | ₹77,00,000 | 26.2% |

**Decision.** The hypothetical values fit the surrounding years better. That alone cannot establish which unit the company intended. The live report retains the first row and flags the dip. The test verifies that all other years and the original input remain unchanged.

## 2. Test which filing wins

> Take the same 19 records and reverse their order. Compare each year's selected ID, revenue, profit and warning state. Then remove only the “Revised” note from S1171 in a fresh copy. Explain what evidence permits one filing to supersede another. Preserve both source records and show what a reader sees when the evidence is insufficient.

**Observed.** Reversing the rows preserved all selected values, 18 unique filings and the missing accounts in 2020–21. S1171 remained the selected revision for 2021–22. Removing the revision note left S1166 and S1171 visible, with a conflict warning and no chosen figures.

Run both reviews with `node --test tests/review.test.js`. See [the test cases](../tests/review.test.js).

## 3. Check the phone layout against a known failure

> At 390 pixels wide, can a reader identify the amber point without guessing from adjacent years? Test the first build and the latest build. Identify what the existing assertion actually checks. Replace it with a test that fails on the first build, then repeat at 320, 390, 415, 768, 825, 1024 and 1366 pixels.

| [Initial build](https://github.com/Surajmishra7399/filesure-story/tree/3e1d796) | [Fixed chart](../docs/chart.js) |
| --- | --- |
| ![Initial chart with an amber point between FY23 and FY25 and no FY24 tick](before.png) | ![Revised chart with a visible amber 24 tick](after.png) |

The initial chart skipped alternate labels to prevent crowding. That hid the exact year requiring attention. The first test searched the entire chart card for “24”. It passed both builds because the heading contained “2024–25”.

**Fix.** The chart uses compact year labels on narrow screens. The [browser test](../tests/browser.cjs) now waits for the chart to resize, requires exactly one flagged axis label, then checks its text. The original chart had zero flagged labels at 390 pixels. The fixed chart had one. All seven widths passed.

Run `npm run test:browser` after the setup in the [project README](../README.md).
