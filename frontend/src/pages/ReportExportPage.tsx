import { CheckCircle2, Download, ExternalLink, FolderOpen, ListChecks } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useToast } from "../components/common/Toast";
import { PageHeader } from "../components/layout/PageHeader";
import { Button } from "../components/ui/Button";
import { useWorkflow } from "../features/files/WorkflowContext";
import { plural } from "../features/validation/discrepancyNotes";
import { checkBackendHealth } from "../services/apiClient";
import { exportPdf, openPdfExternally, openReportFolderExternally, savedReportInfo } from "../services/reportApi";

interface ExportedReportState {
  filename: string;
}

function reportKey(report: ExportedReportState) {
  return report.filename;
}

const primaryActionClass = "inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-hover active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500 disabled:shadow-none disabled:active:scale-100";
const secondaryActionClass = "inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-slate-300 bg-panel px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:border-slate-400 hover:bg-slate-50 active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 disabled:cursor-not-allowed disabled:opacity-60 disabled:active:scale-100";
const reportPanelClass = "mt-6 w-full max-w-4xl rounded-2xl border border-slate-200 bg-panel p-5";

export function ReportExportPage() {
  const { result } = useWorkflow();
  const [busy, setBusy] = useState(false);
  // Busy state is per report (keyed by path) so one click doesn't spin every row.
  const [busyAction, setBusyAction] = useState<{ key: string; kind: "open" | "folder" } | null>(null);
  const [exportedReports, setExportedReports] = useState<ExportedReportState[]>([]);
  const { showToast } = useToast();

  useEffect(() => {
    if (!result) {
      setExportedReports([]);
      return;
    }

    let active = true;
    void savedReportInfo(result.id)
      .then((reports) => {
        if (active) setExportedReports(reports.map((report) => ({ filename: report.filename })));
      })
      .catch(() => {
        if (active) setExportedReports([]);
      });

    return () => {
      active = false;
    };
  }, [result]);

  if (!result) {
    return (
      <div>
        <PageHeader
          title="Export report"
          description="A PDF report can only be generated after validation has finished."
        />

        <section className={reportPanelClass}>
          <h2 className="text-base font-semibold text-slate-950">No results to export yet</h2>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-600">
            Finish the setup in the comparison builder and run validation. Then come back here to create the PDF report.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link to="/builder" className={primaryActionClass}>
              <ListChecks className="size-4" /> Go to Review & Run
            </Link>
            <Link to="/results" className={secondaryActionClass}>
              Back to Results
            </Link>
            <Link to="/upload" className={secondaryActionClass}>
              Start new validation
            </Link>
          </div>
        </section>
      </div>
    );
  }

  const generateReport = async () => {
    setBusy(true);
    try {
      await checkBackendHealth();
      const report = await exportPdf(result);
      if (!report.blob.size) {
        throw new Error("The report came out empty. Run validation again, then create the PDF again.");
      }

      const nextReport: ExportedReportState = {
        filename: report.filename,
      };
      setExportedReports((current) => [nextReport, ...current.filter((item) => item.filename !== nextReport.filename)]);
      showToast("PDF created.", "success");
    } catch (cause) {
      showToast(cause instanceof Error ? cause.message : "Could not create report.", "error");
    } finally {
      setBusy(false);
    }
  };

  const openReport = async (report: ExportedReportState) => {
    setBusyAction({ key: reportKey(report), kind: "open" });
    try {
      await openPdfExternally(result.id, report.filename);
      showToast("The PDF is open.", "success");
    } catch (cause) {
      showToast(cause instanceof Error ? cause.message : "The PDF could not be opened.", "error");
    } finally {
      setBusyAction(null);
    }
  };

  const openReportFolder = async (report: ExportedReportState) => {
    setBusyAction({ key: reportKey(report), kind: "folder" });
    try {
      await openReportFolderExternally(result.id, report.filename);
      showToast("Opened the report folder.", "success");
    } catch (cause) {
      showToast(cause instanceof Error ? cause.message : "Could not open the report folder.", "error");
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div>
      <PageHeader
        title="Export report"
        description="Create a PDF summary from the completed validation result. Your files stay on this PC and validation does not run again."
      />

      <section className={reportPanelClass}>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm leading-6 text-slate-700">
            <span className="font-semibold text-slate-950">{plural(result.discrepancies.length, "discrepancy", "discrepancies")}</span> found by {plural(result.rule_summaries.length, "rule")} in {plural(result.total_selected_rows, "row")} from {plural(result.data_sources.length, "source")}.
          </p>
          <Button type="button" loading={busy} disabled={busy} onClick={generateReport} className={primaryActionClass}>
            <Download className="size-4" />
            {busy ? "Creating report..." : exportedReports.length ? "Create another PDF" : "Create PDF report"}
          </Button>
        </div>

        {exportedReports.length ? (
          <div className="mt-5 divide-y divide-slate-200 border-t border-slate-200">
            {exportedReports.map((report) => {
              const rowBusy = busyAction?.key === reportKey(report) ? busyAction.kind : null;
              return (
              <div key={reportKey(report)} className="flex flex-col gap-3 py-3 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 items-center gap-2">
                  <CheckCircle2 className="size-5 shrink-0 text-emerald-700" />
                  <p className="min-w-0 break-all text-sm font-semibold text-slate-950">{report.filename}</p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Button type="button" loading={rowBusy === "folder"} onClick={() => void openReportFolder(report)} disabled={Boolean(busyAction)} variant="outline" className={secondaryActionClass} title={`Show ${report.filename} in its folder`}>
                    <FolderOpen aria-hidden="true" className="size-4" /> Show in folder
                  </Button>
                  <Button type="button" loading={rowBusy === "open"} onClick={() => void openReport(report)} disabled={Boolean(busyAction)} variant="outline" className={secondaryActionClass}>
                    <ExternalLink aria-hidden="true" className="size-4" /> {rowBusy === "open" ? "Opening..." : "Open"}
                  </Button>
                </div>
              </div>
              );
            })}
          </div>
        ) : null}
      </section>
    </div>
  );
}
