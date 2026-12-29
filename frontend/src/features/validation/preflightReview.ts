import type { ComparisonDataSource, ComparisonField, ComparisonRule, DataSourcePreview, PresetType, PreviewRow } from "../../types/validation.types";

export type PreflightSeverity = "blocker" | "warning" | "ready";

export interface PreflightItem {
  id: string;
  severity: Exclude<PreflightSeverity, "ready">;
  title: string;
  detail: string;
  sourceId?: string;
  ruleId?: string;
}

export interface PreflightSummary {
  files: number;
  sources: number;
  selectedRows: number;
  mappedFields: number;
  enabledRules: number;
}

export interface PreflightReview {
  status: PreflightSeverity;
  blockers: PreflightItem[];
  warnings: PreflightItem[];
  summary: PreflightSummary;
  canRun: boolean;
}

export interface BuildPreflightReviewInput {
  projectName: string;
  preset: PresetType | "";
  fileCount: number;
  dataSources: ComparisonDataSource[];
  rules: ComparisonRule[];
  sourcePreviews?: Record<string, DataSourcePreview | undefined>;
}

const summaryTerms = ["grand total", "subtotal", "total"];
const sectionTerms = ["lot", "section", "category"];
const footerTerms = ["signature", "prepared by", "approved by", "certified by", "noted by", "checked by"];

function ruleName(rule: ComparisonRule) {
  return rule.rule_name.trim() || "Unnamed rule";
}

function addRuleBlockers(rule: ComparisonRule, blockers: PreflightItem[]) {
  if (!rule.enabled) return;

  if (!rule.rule_name.trim()) {
    blockers.push({
      id: `rule-${rule.id}-name`,
      ruleId: rule.id,
      severity: "blocker",
      title: "Rule name is missing",
      detail: "Give every enabled rule a clear name before running validation.",
    });
  }

  if (rule.rule_type === "compare_values" && !(rule.left_data_source_id && rule.left_field_id && rule.right_data_source_id && rule.right_field_id)) {
    blockers.push({
      id: `rule-${rule.id}-compare-fields`,
      ruleId: rule.id,
      severity: "blocker",
      title: `${ruleName(rule)} is incomplete`,
      detail: "Choose both expected and actual source fields for this comparison rule.",
    });
  }

  if (rule.rule_type === "formula_check") {
    const formula = rule.formula_settings;
    if (!(rule.left_data_source_id && formula?.operand_field_ids?.[0] && formula?.operand_field_ids?.[1] && formula.result_field_id && formula.operator)) {
      blockers.push({
        id: `rule-${rule.id}-formula`,
        ruleId: rule.id,
        severity: "blocker",
        title: `${ruleName(rule)} is incomplete`,
        detail: "Formula rules need a source, two values, a calculation, and a result field.",
      });
    }
  }

  if ((rule.rule_type === "required_field_check" || rule.rule_type === "duplicate_check") && !(rule.left_data_source_id && rule.left_field_id)) {
    blockers.push({
      id: `rule-${rule.id}-single-field`,
      ruleId: rule.id,
      severity: "blocker",
      title: `${ruleName(rule)} is incomplete`,
      detail: "Choose the source and field this rule should check.",
    });
  }

  if (rule.strictness === "numeric_tolerance" && !rule.numeric_tolerance) {
    blockers.push({
      id: `rule-${rule.id}-numeric-tolerance`,
      ruleId: rule.id,
      severity: "blocker",
      title: `${ruleName(rule)} needs an allowed difference`,
      detail: "Enter how far apart the numbers can be.",
    });
  }

  if (rule.strictness === "currency_tolerance" && !rule.currency_tolerance) {
    blockers.push({
      id: `rule-${rule.id}-currency-tolerance`,
      ruleId: rule.id,
      severity: "blocker",
      title: `${ruleName(rule)} needs an allowed difference`,
      detail: "Enter how far apart the amounts can be.",
    });
  }
}

function rawCellValue(value: string | number | boolean | null | undefined) {
  if (value === null || value === undefined) return "";
  return String(value).trim();
}

function normalizeText(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").replace(/\s+/g, " ").trim();
}

function containsTerm(text: string, term: string) {
  return new RegExp(`(^|\\s)${term.replace(/\s+/g, "\\s+")}(\\s|$)`, "i").test(text);
}

function meaningfulCellValues(row: PreviewRow) {
  return Object.values(row.cells)
    .map(rawCellValue)
    .filter((value) => value.length > 0 && value !== "-" && value !== "—" && value.toLowerCase() !== "n/a");
}

function rowText(row: PreviewRow) {
  return meaningfulCellValues(row).join(" ");
}

function leadingText(row: PreviewRow) {
  return meaningfulCellValues(row).slice(0, 4).join(" ");
}

function looksLikeRepeatedLabelRow(values: string[]) {
  if (values.length < 4) return false;
  const counts = new Map<string, number>();
  for (const value of values.map(normalizeText).filter(Boolean)) {
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  const highestCount = Math.max(0, ...counts.values());
  return highestCount / values.length >= 0.6;
}

function looksLikeHeaderRow(row: PreviewRow, preview: DataSourcePreview) {
  const values = meaningfulCellValues(row);
  if (preview.columns.length < 2 || values.length < 2) return false;
  const normalizedHeaders = new Set(preview.columns.map((column) => normalizeText(column.header_label)).filter(Boolean));
  const exactHeaderHits = values.map(normalizeText).filter((value) => normalizedHeaders.has(value)).length;
  return exactHeaderHits >= Math.min(2, normalizedHeaders.size);
}

function looksLikeSummaryOrSectionRow(row: PreviewRow, term: string) {
  const values = meaningfulCellValues(row);
  const allText = normalizeText(rowText(row));
  const leadText = normalizeText(leadingText(row));
  if (!containsTerm(allText, term)) return false;
  return containsTerm(leadText, term) || values.length <= 3 || looksLikeRepeatedLabelRow(values);
}

function selectedRowIssue(row: PreviewRow, preview: DataSourcePreview) {
  const values = meaningfulCellValues(row);
  const allText = normalizeText(rowText(row));
  const leadText = normalizeText(leadingText(row));
  const nonEmptyRatio = values.length / Math.max(1, Object.keys(row.cells).length);

  if (!values.length) return "blank selected row";
  if (values.length <= 1 || nonEmptyRatio < 0.2) return "mostly empty selected row";
  if (looksLikeHeaderRow(row, preview)) return "looks like a header row";
  if (looksLikeRepeatedLabelRow(values)) return "repeated label row";

  const footerTerm = footerTerms.find((term) => containsTerm(allText, term));
  if (footerTerm) return `contains “${footerTerm}”`;

  const summaryTerm = summaryTerms.find((term) => looksLikeSummaryOrSectionRow(row, term));
  if (summaryTerm) return `summary row: “${summaryTerm}”`;

  const sectionTerm = sectionTerms.find((term) => containsTerm(leadText, term) && values.length <= 4);
  if (sectionTerm) return `section row: “${sectionTerm}”`;

  return null;
}

function mappedValue(row: PreviewRow, preview: DataSourcePreview, columnLetter: string) {
  const column = preview.columns.find((item) => item.letter.toUpperCase() === columnLetter.toUpperCase());
  return rawCellValue(row.cells[column?.header_label ?? columnLetter] ?? row.cells[columnLetter] ?? null);
}

function selectedPreviewRows(source: ComparisonDataSource, preview: DataSourcePreview) {
  const selected = new Set(source.selected_row_numbers);
  const ignored = new Set(source.ignored_row_numbers);
  return preview.rows.filter((row) => selected.has(row.row_number) && !row.ignored && !ignored.has(row.row_number));
}

function selectedRequiredFields(source: ComparisonDataSource) {
  const required = source.fields.filter((field) => field.required);
  return required.length ? required : source.fields.slice(0, Math.min(2, source.fields.length));
}

function fieldName(field: ComparisonField) {
  return (field.custom_display_name || field.field_name || field.original_header_label || field.column_letter || "Unnamed field").trim();
}

function fieldHeader(field: ComparisonField) {
  return (field.original_header_label || "").trim();
}

function fieldColumnExists(field: ComparisonField, preview: DataSourcePreview | undefined) {
  if (!preview) return true;
  return preview.columns.some((column) => column.letter.toUpperCase() === field.column_letter.toUpperCase());
}

function looksGenericFieldName(field: ComparisonField) {
  const name = normalizeText(fieldName(field));
  return !name || /^field \d+$/.test(name) || /^column [a-z]+$/.test(name) || name === "blank header" || name === "unnamed field";
}

function likelyFieldType(label: string) {
  const key = normalizeText(label);
  if (/\b(cost|price|amount|total|value|rate)\b/.test(key)) return "currency";
  if (/\b(qty|quantity|count|percent|percentage)\b/.test(key)) return "number";
  if (/\b(date|time|deadline|created|updated)\b/.test(key)) return "date";
  return "text";
}

function addFieldSetupWarnings(source: ComparisonDataSource, preview: DataSourcePreview | undefined, warnings: PreflightItem[]) {
  if (!source.fields.length) return;

  const sourceName = source.name.trim() || "Unnamed source";
  const names = new Map<string, ComparisonField[]>();
  const columns = new Map<string, ComparisonField[]>();

  for (const field of source.fields) {
    const normalizedName = normalizeText(fieldName(field));
    if (normalizedName) names.set(normalizedName, [...(names.get(normalizedName) ?? []), field]);
    const columnKey = field.column_letter.toUpperCase();
    if (columnKey) columns.set(columnKey, [...(columns.get(columnKey) ?? []), field]);
  }

  const duplicateNames = [...names.values()].filter((fields) => fields.length > 1);
  if (duplicateNames.length) {
    warnings.push({
      id: `source-${source.id}-duplicate-field-names`,
      sourceId: source.id,
      severity: "warning",
      title: `${sourceName} has duplicate field names`,
      detail: "Two or more fields have the same name. Rename them so rules and reports are easier to read.",
    });
  }

  const duplicateColumns = [...columns.values()].filter((fields) => fields.length > 1);
  if (duplicateColumns.length) {
    warnings.push({
      id: `source-${source.id}-duplicate-field-columns`,
      sourceId: source.id,
      severity: "warning",
      title: `${sourceName} uses the same column more than once`,
      detail: "One spreadsheet column is used by more than one field. Continue only if you meant to do this.",
    });
  }

  for (const field of source.fields.slice(0, 12)) {
    const label = fieldName(field);
    const header = fieldHeader(field);

    if (!fieldColumnExists(field, preview)) {
      warnings.push({
        id: `source-${source.id}-field-${field.id}-missing-column`,
        sourceId: source.id,
        severity: "warning",
        title: `${sourceName} field “${label}” points to a missing column`,
        detail: `Column ${field.column_letter} is not in this sheet. Check that the right sheet is selected, or choose another column for this field.`,
      });
      continue;
    }

    if (looksGenericFieldName(field)) {
      warnings.push({
        id: `source-${source.id}-field-${field.id}-generic-name`,
        sourceId: source.id,
        severity: "warning",
        title: `${sourceName} field “${label}” should be renamed`,
        detail: "Use a clear field name from the header, such as Item Description, Quantity, Unit Cost, or Total Cost.",
      });
    }

    if (!header || normalizeText(header) === "blank header") {
      warnings.push({
        id: `source-${source.id}-field-${field.id}-blank-header`,
        sourceId: source.id,
        severity: "warning",
        title: `${sourceName} field “${label}” came from a blank header`,
        detail: "Check that the header row is correct, then rename the field if this column is still valid.",
      });
    }

    const expectedType = likelyFieldType(`${label} ${header}`);
    if (expectedType !== "text" && field.field_type !== expectedType) {
      warnings.push({
        id: `source-${source.id}-field-${field.id}-type-review`,
        sourceId: source.id,
        severity: "warning",
        title: `${sourceName} field “${label}” type should be reviewed`,
        detail: `This field name looks like ${expectedType}, but its type is ${field.field_type}. Change the type if that is not right.`,
      });
    }
  }
}

function addSelectedRowContentWarnings(source: ComparisonDataSource, preview: DataSourcePreview | undefined, warnings: PreflightItem[]) {
  if (!preview || !source.selected_row_numbers.length) return;

  const sourceName = source.name.trim() || "Unnamed source";
  const requiredFields = selectedRequiredFields(source);

  for (const row of selectedPreviewRows(source, preview)) {
    const issue = selectedRowIssue(row, preview);
    const mappedValues = source.fields.map((field) => mappedValue(row, preview, field.column_letter)).filter(Boolean);
    const requiredValues = requiredFields.map((field) => mappedValue(row, preview, field.column_letter)).filter(Boolean);

    if (issue) {
      warnings.push({
        id: `source-${source.id}-row-${row.row_number}-review`,
        sourceId: source.id,
        severity: "warning",
        title: `${sourceName} row ${row.row_number} should be reviewed`,
        detail: `This row looks like a ${issue}. This is only a warning. Continue if it is real data, or exclude it if it is a heading, footer, or total.`,
      });
    }

    if (source.fields.length && !mappedValues.length) {
      warnings.push({
        id: `source-${source.id}-row-${row.row_number}-no-mapped-values`,
        sourceId: source.id,
        severity: "warning",
        title: `${sourceName} row ${row.row_number} has no values`,
        detail: "This row is selected, but the columns you chose are all blank. Check whether it is real data.",
      });
    }

    if (requiredFields.length && !requiredValues.length) {
      warnings.push({
        id: `source-${source.id}-row-${row.row_number}-required-blank`,
        sourceId: source.id,
        severity: "warning",
        title: `${sourceName} row ${row.row_number} is missing required values`,
        detail: "Required fields are blank in this row. Continue only if blank values are expected for this source.",
      });
    }
  }
}

export function buildPreflightReview({ projectName, preset, fileCount, dataSources, rules, sourcePreviews = {} }: BuildPreflightReviewInput): PreflightReview {
  const blockers: PreflightItem[] = [];
  const warnings: PreflightItem[] = [];
  const enabledRules = rules.filter((rule) => rule.enabled);

  if (!projectName.trim()) {
    blockers.push({
      id: "project-name",
      severity: "blocker",
      title: "Session name is missing",
      detail: "Enter a session name so you can find the results and report later.",
    });
  }

  if (!preset) {
    blockers.push({
      id: "preset",
      severity: "blocker",
      title: "Comparison type is missing",
      detail: "Choose a comparison type before running validation.",
    });
  }

  if (fileCount < 1) {
    blockers.push({
      id: "files",
      severity: "blocker",
      title: "No files are available",
      detail: "Upload at least one spreadsheet before running validation.",
    });
  }

  if (!dataSources.length) {
    blockers.push({
      id: "sources",
      severity: "blocker",
      title: "No sources yet",
      detail: "Create at least one source from the uploaded files.",
    });
  }

  for (const source of dataSources) {
    const sourceName = source.name.trim() || "Unnamed source";
    const preview = sourcePreviews[source.id];

    if (!source.row_setup_confirmed) {
      blockers.push({
        id: `source-${source.id}-row-setup`,
        sourceId: source.id,
        severity: "blocker",
        title: `${sourceName} row setup is not confirmed`,
        detail: "Confirm the header row and first data row first. Header row should contain column names; first data row should be the first real record or item, not a title, lot label, blank row, signature row, or total row.",
      });
    }

    if (!source.selected_row_numbers.length) {
      blockers.push({
        id: `source-${source.id}-rows`,
        sourceId: source.id,
        severity: "blocker",
        title: `${sourceName} has no selected rows`,
        detail: "Select only rows that contain real records or items. Exclude headers, section labels, blank rows, signatures, subtotals, and totals.",
      });
    }

    if (!source.fields.length) {
      blockers.push({
        id: `source-${source.id}-fields`,
        sourceId: source.id,
        severity: "blocker",
        title: `${sourceName} has no fields`,
        detail: "Add a field for each column you want to check, such as Item Description, Quantity, Unit Cost, or Total Cost.",
      });
    }

    if (!preview) {
      warnings.push({
        id: `source-${source.id}-preview`,
        sourceId: source.id,
        severity: "warning",
        title: `${sourceName} rows are not loaded yet`,
        detail: "Load the rows again if you changed the file, sheet, or row numbers, or want to check them before running.",
      });
    }

    addFieldSetupWarnings(source, preview, warnings);
    addSelectedRowContentWarnings(source, preview, warnings);
  }

  if (!enabledRules.length) {
    blockers.push({
      id: "enabled-rules",
      severity: "blocker",
      title: "No enabled rules",
      detail: "Enable or create at least one rule before running validation. Start with a direct comparison rule for important fields like description, quantity, unit cost, or total cost.",
    });
  }

  for (const rule of rules) {
    addRuleBlockers(rule, blockers);
  }

  const summary: PreflightSummary = {
    files: fileCount,
    sources: dataSources.length,
    selectedRows: dataSources.reduce((total, source) => total + source.selected_row_numbers.length, 0),
    mappedFields: dataSources.reduce((total, source) => total + source.fields.length, 0),
    enabledRules: enabledRules.length,
  };

  const status: PreflightSeverity = blockers.length ? "blocker" : warnings.length ? "warning" : "ready";

  return {
    status,
    blockers,
    warnings,
    summary,
    canRun: blockers.length === 0,
  };
}

export function preflightErrorMessage(review: PreflightReview) {
  if (review.canRun) return "";
  const first = review.blockers[0];
  const extra = review.blockers.length > 1 ? ` There are ${review.blockers.length - 1} more item(s) to fix.` : "";
  return first ? `${first.title}. ${first.detail}${extra}` : "Review the setup before running validation.";
}
