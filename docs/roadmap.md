# Implementation status

- Phase 1: scaffold and contracts — complete
- Phase 2: file loading, detection, extraction, normalization, and tests — complete
- Phase 3: strict matching and core validators — complete
- Phase 4: session/report metadata persistence — complete (templates were removed and are reserved for a future version)
- Phase 5: connected frontend workflow — complete
- Phase 6: PDF reporting — complete
- Phase 7: non-destructive corrected-copy extension point — service exists, not exposed by any route yet
- Phase 8: disabled AI interface and local-provider extension point — complete

## Planned updates (to-do)

Rules for both features:

- No AI or paid services.
- Files stay on the user's computer.
- Original files are never changed.
- Existing comparisons and saved sessions must keep working.
- Every new check needs tests.

### 1. One-file checking

**Goal:** Check one spreadsheet for mistakes without needing a second file.

**Size:** Medium

**Already finished (no task needed)**

- A session can start, run and export a PDF with one file. No step requires a second file: [preflightReview.ts](../frontend/src/features/validation/preflightReview.ts), [validation_service.py](../backend/app/services/validation_service.py).
- Blank required cells are found by the "Required field check" rule, and wrong row totals (such as quantity × unit price) by the "Formula check" rule: [validation_service.py](../backend/app/services/validation_service.py).
- These findings already show the file, sheet, row and a reason, and appear in the PDF: [ValidationResultsPage.tsx](../frontend/src/pages/ValidationResultsPage.tsx), [pdf_report_generator.py](../backend/app/reports/pdf_report_generator.py).

**What is missing**

- **Repeated rows:** the duplicate rule can compare several columns, but the rule form cannot select them. Changing the form's field also leaves the rule checking the old column, and blank cells are reported as duplicates of each other: [RuleDrawer.tsx](../frontend/src/components/validation/builder/RuleDrawer.tsx), [validation_service.py](../backend/app/services/validation_service.py).
- **Text in number columns:** one bad value stops the whole run with an error instead of becoming a finding: [validation_service.py](../backend/app/services/validation_service.py).
- **Dates:** dates are treated as plain text, and the date normalizer is an empty placeholder: [extraction_service.py](../backend/app/services/extraction_service.py), [date_normalizer.py](../backend/app/normalizers/date_normalizer.py).
- **Unusual numbers:** no check exists.
- **Column location:** the column letter is read from the file but not stored on findings: [comparison_models.py](../backend/app/models/comparison_models.py).
- **"Correct as is":** findings have no review status or stable ID, and running the checks again replaces the saved findings: [comparison_models.py](../backend/app/models/comparison_models.py), [session_repository.py](../backend/app/repositories/session_repository.py).

**Tasks**

- [ ] Find repeated rows by letting the duplicate rule check several columns or the whole row. Fix the field selection and blank-cell problems above.
- [ ] Flag unusual numbers, such as a price of 90,000 in a column where most prices are near 900.
- [ ] Flag text in number columns as a finding, and let the other checks finish.
- [ ] Flag mixed date formats in the same column.
- [ ] Show the column with the sheet and row, and give a plain reason for each new finding.
- [ ] Replace two-file wording, such as "Actual: No matching row", in one-file results and PDFs.
- [ ] Let the user mark a finding as "Correct as is", and keep that choice after reopening the session or running the checks again.
- [ ] Include the new findings, their columns and the "Correct as is" status in the PDF report.
- [ ] Add tests for every new check, a full one-file session, and opening a session saved before this update.

**Done when:** one test file containing a blank required cell, a repeated row, a wrong row total, a price of 90,000 among prices near 900, text in a number column and mixed date formats produces each expected finding with its sheet, row, column and reason, and a finding marked "Correct as is" keeps that status after a reopen and a re-run and shows it in the PDF.

**Open questions**

- Should "wrong totals" also cover subtotals and grand totals at the bottom of a sheet? Only row totals are checked today.
- Does a repeated row mean every column matches, or only the columns the user picks?
- Should the checks run automatically, or should the user add each one as a rule, as they do now?
- Should the user be able to adjust how far a number must be from the others before it is flagged?
- Should "Correct as is" findings stay in the issue count, or be counted separately?

### 2. Supplier comparison

**Goal:** Compare quotations from three or more suppliers fairly.

**Size:** Large

**Already finished (no task needed)**

- A session accepts up to 10 files, and each file can have its own sheet, rows and columns mapped: [UploadFilesPage.tsx](../frontend/src/pages/UploadFilesPage.tsx), [ComparisonBuilderPage.tsx](../frontend/src/pages/ComparisonBuilderPage.tsx).

**What can be reused**

- Row matching by item number or text, for two sources at a time: [validation_service.py](../backend/app/services/validation_service.py).
- Text and number clean-up: [text_normalizer.py](../backend/app/normalizers/text_normalizer.py), [number_normalizer.py](../backend/app/normalizers/number_normalizer.py).
- Session saving and PDF building: [session_repository.py](../backend/app/repositories/session_repository.py), [pdf_report_generator.py](../backend/app/reports/pdf_report_generator.py).

**What is missing**

- **Suppliers and quote details:** there is no dedicated place to store a supplier name, pack size, delivery fee, VAT or expiry date: [comparison_models.py](../backend/app/models/comparison_models.py).
- **Matching across three or more files:** each rule compares only two sources, and there is no uncertain-match status or way to correct a match. The separate matching service is an empty placeholder: [validation_service.py](../backend/app/services/validation_service.py), [matching_service.py](../backend/app/services/matching_service.py).
- **Currency:** currency signs are removed when prices are read, so USD 100 and PHP 100 look equal: [number_normalizer.py](../backend/app/normalizers/number_normalizer.py).
- **Prices and totals:** there is no pack-size conversion, side-by-side view, supplier total or cheapest split. This needs new backend code, a new page and a new PDF layout.

**Tasks**

- [ ] Assign one quotation to each supplier, and match the same items across all of them.
- [ ] Let the user confirm or correct uncertain matches, and save those choices with the session.
- [ ] Convert pack sizes to the same unit, such as a box of 12 to a price per piece.
- [ ] Ask the user when a pack size is missing. Never guess it, and do not rank that price until it is known.
- [ ] Show prices side by side and mark the lowest price per item.
- [ ] Show missing items, delivery fees, VAT and quote expiry dates.
- [ ] Keep the currency of each quotation, and never rank prices in different currencies against each other without a conversion the user has approved.
- [ ] Show the total per supplier and the cheapest split between suppliers.
- [ ] Export the comparison as a PDF report.
- [ ] Add tests for matching, pack-size conversion, missing pack sizes, missing items, currencies, totals, the cheapest split, the PDF, and opening a session saved before this update.

**Done when:** three test quotations with one uncertain match, one missing item, one missing pack size and different delivery fees, VAT and expiry dates produce the expected price per piece, lowest prices, supplier totals and cheapest split after the user confirms the match and enters the pack size, that price stays unranked until then, and the PDF shows the same figures as the screen.

**Open questions**

- Where do the needed quantities come from: a separate request list, or the quotations themselves?
- How should a supplier's total be compared when some items are missing from its quotation?
- Should the cheapest split include delivery fees, minimum orders and whole packs in the first version?
- Should prices be compared with or without VAT when suppliers quote differently?
- Should expired quotations be left out of the ranking, or only marked as expired?
- Are quotations in different currencies expected? If so, will the user enter the exchange rate?
