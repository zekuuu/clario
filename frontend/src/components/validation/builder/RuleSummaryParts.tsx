import { ArrowRight } from "lucide-react";
import type { ComparisonDataSource, ComparisonField } from "../../../types/validation.types";
import { fieldLabel } from "../../../features/validation/builderModel";

/** The two fields a rule compares. File names are only shown when there are more than two to tell apart. */
export function RuleFieldLine({ left, right, leftField, rightField, showSources }: {
  left?: ComparisonDataSource;
  right?: ComparisonDataSource;
  leftField?: ComparisonField;
  rightField?: ComparisonField;
  showSources: boolean;
}) {
  const describe = (source?: ComparisonDataSource, field?: ComparisonField) =>
    showSources ? `${fieldLabel(field)} in ${source?.name ?? "Source"}` : fieldLabel(field);
  return (
    <p className="mt-0.5 flex min-w-0 items-center gap-1.5 text-sm text-slate-600">
      <span className="min-w-0 truncate" title={left?.name}>{describe(left, leftField)}</span>
      {right ? (
        <>
          <ArrowRight className="size-3.5 shrink-0 text-slate-400" aria-label="compared with" />
          <span className="min-w-0 truncate" title={right.name}>{describe(right, rightField)}</span>
        </>
      ) : null}
    </p>
  );
}

export function Summary({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <p className="text-xs text-slate-500">{label}</p>
      <p className="mt-0.5 text-xl font-semibold">{value}</p>
    </div>
  );
}

export function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className="mt-0.5 font-semibold text-slate-900">{value}</dd>
    </div>
  );
}
