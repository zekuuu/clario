import { ArrowDownToLine, CheckCircle2, ExternalLink, FolderOpen, RefreshCw, Settings2, ShieldCheck, X } from "lucide-react";
import { Channel, invoke, isTauri } from "@tauri-apps/api/core";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { appConfig } from "../../app/config";
import { Button } from "../ui/Button";
import { ModalDialog } from "../common/ModalDialog";
import { Logo } from "./AppShell";

type UpdateInfo = { version: string; notes: string; preview: boolean; size: number };
type DownloadProgress = { downloaded: number; total: number | null };
type Phase = "idle" | "checking" | "current" | "available" | "downloading" | "ready" | "installing";
const installedApp = import.meta.env.PROD && isTauri();
const autoKey = "clario:updates:auto-check";
const previewKey = "clario:updates:preview";

function readPreference(key: string) {
  try { return localStorage.getItem(key) === "true"; }
  catch { return false; }
}

function savePreference(key: string, value: boolean) {
  try { localStorage.setItem(key, String(value)); }
  catch { /* Preference remains available for this session. */ }
}

function megabytes(bytes: number) {
  return (bytes / 1024 / 1024).toFixed(1) + " MB";
}

function Preference({ title, description, checked, onChange, disabled = false }: {
  title: string; description: string; checked: boolean; onChange: (value: boolean) => void; disabled?: boolean;
}) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-5 px-4 py-3.5 has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60">
      <span className="min-w-0">
        <span className="block text-sm font-medium text-slate-900">{title}</span>
        <span className="mt-1 block text-xs leading-5 text-slate-500">{description}</span>
      </span>
      <span className="relative mt-1 flex shrink-0 items-center">
        <input
          type="checkbox" role="switch" className="peer sr-only"
          checked={checked} onChange={event => onChange(event.target.checked)} disabled={disabled}
        />
        <span aria-hidden="true" className="relative block h-6 w-11 rounded-full bg-slate-300 transition-colors peer-checked:bg-brand peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-emerald-700">
          <span className={`absolute top-0.5 size-5 rounded-full bg-white shadow-sm transition-transform ${checked ? "translate-x-5" : "translate-x-0.5"}`} />
        </span>
      </span>
    </label>
  );
}

export function DesktopSettings({ collapsed, hasUnsavedSetup }: { collapsed: boolean; hasUnsavedSetup: boolean }) {
  const titleId = useId();
  const [open, setOpen] = useState(false);
  const [autoCheck, setAutoCheck] = useState(() => readPreference(autoKey));
  const [previews, setPreviews] = useState(() => readPreference(previewKey));
  const [phase, setPhase] = useState<Phase>("idle");
  const [update, setUpdate] = useState<UpdateInfo | null>(null);
  const [progress, setProgress] = useState<DownloadProgress>({ downloaded: 0, total: null });
  const [error, setError] = useState("");
  const [confirmInstall, setConfirmInstall] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const startupChecked = useRef(false);
  const checking = useRef(false);
  const busy = phase === "checking" || phase === "downloading" || phase === "installing";
  const updateAvailable = Boolean(update);

  const check = useCallback(async (includePreviews: boolean) => {
    if (!installedApp || checking.current) return;
    checking.current = true;
    setError("");
    setUpdate(null);
    setPhase("checking");
    setConfirmInstall(false);
    try {
      const result = await invoke<UpdateInfo | null>("check_update", { includePreviews });
      setUpdate(result);
      setPhase(result ? "available" : "current");
    } catch (cause) {
      setError(String(cause));
      setPhase("idle");
    } finally {
      checking.current = false;
    }
  }, []);

  useEffect(() => {
    if (startupChecked.current) return;
    startupChecked.current = true;
    if (autoCheck && installedApp) void check(previews);
  }, [autoCheck, previews, check]);

  const download = async () => {
    setError("");
    setProgress({ downloaded: 0, total: update?.size ?? null });
    setPhase("downloading");
    const channel = new Channel<DownloadProgress>();
    channel.onmessage = next => setProgress(next);
    try {
      const completed = await invoke<boolean>("download_update", { progress: channel });
      setPhase(completed ? "ready" : "available");
    } catch (cause) {
      setError(String(cause));
      setPhase("available");
    }
  };

  const action = async (command: string) => {
    setError("");
    try { await invoke(command); }
    catch (cause) { setError(String(cause)); }
  };

  const install = async () => {
    setConfirmInstall(false);
    setPhase("installing");
    setError("");
    try { await invoke("install_update"); }
    catch (cause) { setError(String(cause)); setPhase("ready"); }
  };

  const discard = async () => {
    setError("");
    setConfirmInstall(false);
    try {
      await invoke("discard_update");
      setPhase("available");
      setProgress({ downloaded: 0, total: null });
    } catch (cause) { setError(String(cause)); }
  };

  const close = () => {
    if (phase === "installing" || phase === "downloading") return;
    setConfirmInstall(false);
    setConfirmRemove(false);
    setOpen(false);
  };
  const total = progress.total ?? update?.size ?? 0;
  const percent = total ? Math.min(100, Math.round(progress.downloaded / total * 100)) : 0;

  return (
    <>
      <button
        type="button" onClick={() => setOpen(true)}
        title="Settings & updates" aria-label={updateAvailable ? "Settings & updates, update available" : "Settings & updates"}
        className={`relative flex min-h-10 items-center gap-2.5 rounded-xl border border-slate-200 bg-panel text-sm font-medium text-slate-700 hover:bg-slate-50 hover:text-emerald-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 ${collapsed ? "mx-auto size-10 justify-center" : "mx-3 justify-start px-3"}`}
      >
        <Settings2 aria-hidden="true" className="size-4 shrink-0" />
        {!collapsed && <span className="flex-1 text-left">Settings & updates</span>}
        {updateAvailable && <span className={`size-2 rounded-full bg-emerald-500 ${collapsed ? "absolute right-1.5 top-1.5" : ""}`} />}
      </button>
      {open && (
        <ModalDialog labelledBy={titleId} onClose={close} layerClassName="z-[128]" className="flex max-h-[calc(100dvh-2rem)] w-full max-w-[600px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-panel shadow-2xl">
          <header className="flex shrink-0 items-center gap-3 border-b border-slate-200 px-5 py-4">
            <div className="grid size-10 shrink-0 place-items-center rounded-xl border border-slate-200 bg-panel"><Logo className="size-7 object-contain" /></div>
            <div className="min-w-0 flex-1">
              <h2 id={titleId} className="text-base font-semibold text-slate-950">Settings & updates</h2>
              <p className="mt-0.5 text-xs text-slate-500">Clario {appConfig.version}</p>
            </div>
            <Button variant="ghost" size="sm" aria-label="Close settings" title="Close settings" disabled={phase === "downloading" || phase === "installing"} onClick={close} className="size-9 p-0"><X aria-hidden="true" className="size-4" /></Button>
          </header>
          <div className="min-h-0 space-y-6 overflow-y-auto px-5 py-5">
            <section aria-labelledby="update-title">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3 id="update-title" className="text-sm font-semibold text-slate-950">Software updates</h3>
                <span className="inline-flex items-center gap-1.5 text-xs text-slate-500"><ShieldCheck aria-hidden="true" className="size-4 text-emerald-700" /> Signed updates</span>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                {!installedApp ? (
                  <p className="text-sm leading-6 text-slate-600">Update controls are available in the installed Windows app.</p>
                ) : update ? (
                  <>
                    <div className="flex items-start gap-3">
                      <div className="grid size-9 shrink-0 place-items-center rounded-lg bg-emerald-100 text-emerald-700"><ArrowDownToLine aria-hidden="true" className="size-4" /></div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-950">Clario {update.version} {phase === "ready" ? "is ready to install" : "is available"}</p>
                        <p className="mt-1 text-xs text-slate-500">{megabytes(update.size)}{update.preview ? " · Preview release" : " · Stable release"}</p>
                      </div>
                    </div>
                    {update.notes && <details className="mt-3 rounded-lg border border-slate-200 bg-panel px-3 py-2 text-xs text-slate-600"><summary className="cursor-pointer font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-600">Release notes</summary><p className="mt-2 max-h-36 overflow-y-auto whitespace-pre-wrap break-words leading-5">{update.notes}</p></details>}
                    {phase === "downloading" && <div className="mt-4" role="status" aria-live="polite">
                      <div className="mb-2 flex justify-between text-xs text-slate-600"><span>{percent === 100 ? "Verifying update…" : "Downloading update…"}</span><span>{percent}%</span></div>
                      <progress aria-label="Update download progress" max={100} value={percent} className="h-2 w-full accent-emerald-600" />
                    </div>}
                    {confirmInstall && <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm">
                      <p className="font-semibold text-slate-950">Close Clario and start the installer?</p>
                      <p className="mt-1 text-xs leading-5 text-slate-700">{hasUnsavedSetup ? "Your unsaved fields and rules will be lost. Saved sessions and reports will remain." : "Saved sessions and reports will remain. You can review the installation choices in setup."}</p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <Button size="sm" variant="outline" onClick={() => setConfirmInstall(false)}>Keep working</Button>
                        <Button size="sm" onClick={() => void install()}>Continue to installer</Button>
                      </div>
                    </div>}
                    {!confirmInstall && <div className="mt-4 flex flex-wrap items-center gap-2">
                      {phase === "available" && <><Button size="sm" onClick={() => void download()}><ArrowDownToLine aria-hidden="true" className="size-4" /> Download update</Button><Button variant="ghost" size="sm" onClick={close}>Later</Button></>}
                      {phase === "downloading" && <Button variant="outline" size="sm" onClick={() => void action("cancel_update_download")}>Cancel download</Button>}
                      {phase === "ready" && <><Button size="sm" onClick={() => setConfirmInstall(true)}>Install update</Button><Button variant="outline" size="sm" onClick={close}>Later</Button><Button variant="ghost" size="sm" onClick={() => void discard()}>Discard download</Button></>}
                      {phase === "installing" && <Button loading size="sm">Opening installer</Button>}
                    </div>}
                  </>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-sm font-semibold text-slate-950">
                        {phase === "current" && <CheckCircle2 aria-hidden="true" className="size-4 text-emerald-700" />}
                        {phase === "checking" ? "Checking for updates…" : phase === "current" ? "No newer release available" : "Check for a newer version"}
                      </div>
                      <p className="mt-1 text-xs leading-5 text-slate-500">{phase === "current" && !previews ? "Only stable releases were checked. Turn on preview releases below to include early versions." : "Downloads and installation always require your approval."}</p>
                    </div>
                    <Button variant="outline" size="sm" loading={phase === "checking"} onClick={() => void check(previews)}><RefreshCw aria-hidden="true" className="size-4" /> Check now</Button>
                  </div>
                )}
              </div>
              {error && <p role="alert" className="mt-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
              <div className="mt-3 divide-y divide-slate-200 rounded-xl border border-slate-200">
                <Preference title="Check at startup" description="Check GitHub when Clario opens. Contacts GitHub with Clario's version; no spreadsheet data is sent." checked={autoCheck} onChange={value => { setAutoCheck(value); savePreference(autoKey, value); }} />
                <Preference title="Include preview releases" description="Receive update offers for early versions as well as stable releases." checked={previews} disabled={busy || phase === "ready"} onChange={value => { setPreviews(value); savePreference(previewKey, value); setUpdate(null); setPhase("idle"); }} />
              </div>
              <Button className="mt-3" variant="ghost" size="sm" disabled={!installedApp} onClick={() => void action("open_release_page")}><ExternalLink aria-hidden="true" className="size-3.5" /> View releases on GitHub</Button>
            </section>
            <section aria-labelledby="installation-title" className="border-t border-slate-200 pt-5">
              <h3 id="installation-title" className="mb-3 text-sm font-semibold text-slate-950">Installation & data</h3>
              <div className="divide-y divide-slate-200 rounded-xl border border-slate-200">
                <div className="flex flex-wrap items-center justify-between gap-3 p-3.5">
                  <div className="flex-1"><p className="text-sm font-medium text-slate-900">Local data folder</p><p className="mt-1 text-xs text-slate-500">Your saved sessions, spreadsheets and reports.</p></div>
                  <Button size="sm" variant="outline" disabled={!installedApp} onClick={() => void action("open_data_folder")}><FolderOpen aria-hidden="true" className="size-4" /> Open folder</Button>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 p-3.5">
                  <div className="flex-1"><p className="text-sm font-medium text-slate-900">Installation folder</p><p className="mt-1 text-xs text-slate-500">Clario program files and uninstall.exe.</p></div>
                  <Button size="sm" variant="outline" disabled={!installedApp} onClick={() => void action("open_installation_folder")}><FolderOpen aria-hidden="true" className="size-4" /> Open folder</Button>
                </div>
                <div className="p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex-1"><p className="text-sm font-medium text-slate-900">Uninstall Clario</p><p className="mt-1 text-xs text-slate-500">Choose whether to keep personal sessions in the Windows uninstaller.</p></div>
                    <Button size="sm" variant="outline" disabled={!installedApp || busy} onClick={() => setConfirmRemove(!confirmRemove)}>Uninstall options</Button>
                  </div>
                  {confirmRemove && <div className="mt-3 rounded-lg bg-slate-50 p-3">
                    <p className="text-xs leading-5 text-slate-600">Clario will close and the Windows uninstaller will open. {hasUnsavedSetup ? "Your unsaved setup will be lost. " : ""}The uninstaller lets you confirm removal and choose whether to keep your data.</p>
                    <div className="mt-3 flex gap-2"><Button variant="ghost" size="sm" onClick={() => setConfirmRemove(false)}>Cancel</Button><Button size="sm" onClick={() => void action("open_uninstaller")}>Open uninstaller</Button></div>
                  </div>}
                </div>
              </div>
            </section>
          </div>
          <footer className="shrink-0 border-t border-slate-200 px-5 py-3 text-xs leading-5 text-slate-500">Update checks contact GitHub. Your spreadsheet contents, sessions and reports stay on this computer.</footer>
        </ModalDialog>
      )}
    </>
  );
}
