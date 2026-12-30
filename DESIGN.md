# Clario design notes

People use Clario to find the one value that is wrong in hundreds of rows. The screen should make that value the first thing they see.

- **Yellow means "this is different".** `--color-difference` (`#f3bd57`) marks the words or numbers that do not match. Nothing else uses it, so do not use it for warnings, buttons or decoration.
- **Green is for actions and "done".** One solid green button per page: the next step.
- **Lists are rows with lines between them**, not a box around every item. Use one panel for a group, and no panel inside a panel.
- **Show what is unusual.** "Required" and "Off" are worth a label. "Optional" and "Enabled" are normal, so leave them out.
- **Two corner sizes:** 8px for controls, 12px for panels and pop-ups. Both are set in `frontend/src/styles/tokens.css`.
- **Shadows only on things that float:** menus, pop-ups, drawers and the step bar.
- **Labels use normal capitals.** No small uppercase labels above headings.
- **Say it once.** If a heading already explains a field, the field has no help text.
- **Words:** use the ones people use at work, such as discrepancy, row, column and sheet. No technical terms.
- The app uses Segoe UI because it is a Windows app.
