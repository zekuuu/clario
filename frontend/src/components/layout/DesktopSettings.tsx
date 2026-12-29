import { ArrowDownToLine, CheckCircle2, ExternalLink, FolderOpen, RefreshCw, Settings2, ShieldCheck, X } from "lucide-react";
import { Channel, invoke, isTauri } from "@tauri-apps/api/core";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { appConfig } from "../../app/config";
import { Button } from "../ui/Button";
import { ModalDialog } from "../common/ModalDialog";
import { useToast } from "../common/Toast";
import { Logo } from "./AppShell";

type UpdateInfo = { version: string; notes: string; preview: boolean; size: number; personal: boolean };
type DownloadProgress = { downloaded: number; total: number | null };
type Phase = "idle" | "checking" | "current" | "available" | "downloading" | "ready" | "installing";
// Browser tests set the flag to stand in for the installed app; production builds drop that branch.
const installedApp = isTauri() && (import.meta.env.PROD || "__CLARIO_TEST_INSTALLED__" in window);
const autoKey = "clario:updates:auto-check";
const previewKey = "clario:updates:preview";
const installingKey = "clario:updates:installing";
const failedKey = "clario:updates:failed";
const lastCheckedKey = "clario:updates:last-checked";
const AUTO_CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;
/** The first check can run before the network is up. */
const RETRY_INTERVAL_MS = 15 * 60 * 1000;
const RESTART_DELAY_MS = 30_000;
/** A check often answers in a blink, which reads as "nothing happened". */
const MIN_CHECK_MS = 900;

function readPreference(key: string, fallback: boolean) {
  try {
    const saved = localStorage.getItem(key);
    return saved === null ? fallback : saved === "true";
  }
  catch { return fallback; }
}

function savePreference(key: string, value: boolean) {
  try { localStorage.setItem(key, String(value)); }
  catch { /* Preference remains available for this session. */ }
}

/** Setup closes and reopens Clario, so the next start says how the update went. Read once. */
function takeInstallingVersion() {
  try {
    const version = localStorage.getItem(installingKey);
    localStorage.removeItem(installingKey);
    return version;
  }
  catch { return null; }
}

/** A version that failed once is only installed again on request, so Clario can never restart in a loop. */
function failedBefore(version: string) {
  try { return localStorage.getItem(failedKey) === version; }
  catch { return true; }
}

function readLastChecked() {
  try {
    const saved = new Date(localStorage.getItem(lastCheckedKey) ?? "");
    return Number.isNaN(saved.getTime()) ? null : saved;
  }
  catch { return null; }
}

function describeTime(time: Date) {
  const clock = time.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  return time.toDateString() === new Date().toDateString() ? `today at ${clock}` : `${time.toLocaleDateString(undefined, { month: "short", day: "numeric" })} at ${clock}`;
}

/** Release notes are written in Markdown; show them as plain text. */
function plainNotes(notes: string) {
  return notes
    .replace(/^## .*\n+/, "")
    .replace(/^#+\s*/gm, "")
    .replace(/^- /gm, "• ")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .trim();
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

export function DesktopSettings({ collapsed, hasUnsavedSetup, idle }: {
  collapsed: boolean; hasUnsavedSetup: boolean;
  /** Nothing is open or half done, so a restart costs the user nothing. */
  idle: boolean;
}) {
  const titleId = useId();
  const { showToast } = useToast();
  const [open, setOpen] = useState(false);
  const [autoCheck, setAutoCheck] = useState(() => readPreference(autoKey, true));
  const [previews, setPreviews] = useState(() => readPreference(previewKey, false));
  const [phase, setPhase] = useState<Phase>("idle");
  const [update, setUpdate] = useState<UpdateInfo | null>(null);
  const [progress, setProgress] = useState<DownloadProgress>({ downloaded: 0, total: null });
  const [error, setError] = useState("");
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [lastChecked, setLastChecked] = useState(readLastChecked);
  const [dismissedVersion, setDismissedVersion] = useState<string | null>(null);
  const startupChecked = useRef(false);
  const checking = useRef(false);
  const unsavedSetup = useRef(hasUnsavedSetup);
  unsavedSetup.current = hasUnsavedSetup;
  const busy = phase === "checking" || phase === "downloading" || phase === "installing";
  const updateAvailable = Boolean(update);

  const install = useCallback(async (version: string) => {
    setPhase("installing");
    setError("");
    try { localStorage.setItem(installingKey, version); }
    catch { /* Only the message after the restart is lost. */ }
    // On success Clario closes here and setup opens the new version.
    try { await invoke("install_update"); }
    catch (cause) { takeInstallingVersion(); setError(String(cause)); setPhase("ready"); }
  }, []);

  /** Runs in the background: nothing is shown until the update is ready or has failed. */
  const download = useCallback(async (found: UpdateInfo, installWhenDone: boolean) => {
    setError("");
    setDismissedVersion(null);
    setProgress({ downloaded: 0, total: found.size });
    setPhase("downloading");
    const channel = new Channel<DownloadProgress>();
    channel.onmessage = next => setProgress(next);
    try {
      if (!await invoke<boolean>("download_update", { progress: channel })) { setDismissedVersion(found.version); setPhase("available"); return; }
    } catch (cause) {
      setError(String(cause));
      setPhase("available");
      return;
    }
    // Restarting would lose fields and rules that were never run, so ask first.
    if (installWhenDone && !unsavedSetup.current) await install(found.version);
    else setPhase("ready");
  }, [install]);

  const check = useCallback(async (includePreviews: boolean, downloadToo: boolean, minimumMs = 0) => {
    if (!installedApp || checking.current) return;
    checking.current = true;
    setError("");
    setUpdate(null);
    setPhase("checking");
    let found: UpdateInfo | null = null;
    const shownLongEnough = new Promise(resolve => window.setTimeout(resolve, minimumMs));
    try {
      found = await invoke<UpdateInfo | null>("check_update", { includePreviews });
      await shownLongEnough;
      const now = new Date();
      setLastChecked(now);
      try { localStorage.setItem(lastCheckedKey, now.toISOString()); }
      catch { /* Only the time shown in settings is lost. */ }
      setUpdate(found);
      setPhase(found ? "available" : "current");
    } catch (cause) {
      await shownLongEnough;
      setError(String(cause));
      setPhase("idle");
    } finally {
      checking.current = false;
    }
    if (found && downloadToo) await download(found, false);
  }, [download]);

  useEffect(() => {
    if (startupChecked.current) return;
    startupChecked.current = true;
    const installing = installedApp ? takeInstallingVersion() : null;
    if (installing === appConfig.version) showToast(`Clario was updated to version ${installing}.`, "success");
    else if (installing) {
      try { localStorage.setItem(failedKey, installing); }
      catch { /* failedBefore() also reports true when storage is unavailable. */ }
      showToast("The update did not finish. Your current version still works. You can try again.", "error");
    }
    if (autoCheck && installedApp) void check(previews, true);
  }, [autoCheck, previews, check, showToast]);

  // A found, downloading or downloaded update is left alone: checking again would discard it.
  const canRecheck = !open && !update && !busy;
  useEffect(() => {
    if (!autoCheck || !installedApp || !canRecheck) return undefined;
    const timer = window.setInterval(() => void check(previews, true), error ? RETRY_INTERVAL_MS : AUTO_CHECK_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [autoCheck, canRecheck, previews, check, error]);

  const restartsAlone = phase === "ready" && idle && !hasUnsavedSetup && !open && !error && update?.personal === true && update.version !== dismissedVersion && !failedBefore(update.version);
  const readyVersion = update?.version;
  useEffect(() => {
    if (!restartsAlone || !readyVersion) return undefined;
    const timer = window.setTimeout(() => void install(readyVersion), RESTART_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [restartsAlone, readyVersion, install]);

  const action = async (command: string) => {
    setError("");
    try { await invoke(command); }
    catch (cause) { setError(String(cause)); }
  };

  const close = () => {
    if (phase === "installing") return;
    setConfirmRemove(false);
    setDismissedVersion(update?.version ?? null);
    setOpen(false);
  };
  const dismiss = () => (open ? close() : setDismissedVersion(update?.version ?? null));
  const total = progress.total ?? update?.size ?? 0;
  const percent = total ? Math.min(100, Math.round(progress.downloaded / total * 100)) : 0;

  const updateSteps = update && (
    <>
      {phase === "downloading" && <div className="mt-3">
        <div className="mb-2 flex justify-between text-xs text-slate-600"><span>{percent === 100 ? "Checking the download…" : "Downloading update…"}</span><span className="tabular-nums">{(progress.downloaded / 1024 / 1024).toFixed(1)} of {megabytes(total)}</span></div>
        <progress aria-label="Update download progress" max={100} value={percent} className="block h-2 w-full appearance-none overflow-hidden rounded-full [&::-webkit-progress-bar]:bg-slate-200 [&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:bg-brand [&::-webkit-progress-value]:transition-[inline-size] [&::-webkit-progress-value]:duration-200" />
      </div>}
      {phase === "ready" && <p className="mt-2 text-xs leading-5 text-slate-700">{hasUnsavedSetup ? "Restarting now loses the fields and rules you have not run yet. Saved sessions and reports are kept." : restartsAlone ? "Clario will restart in less than a minute to finish the update." : "Restart Clario to finish the update. It takes about a minute."}</p>}
      {phase === "installing" && <p className="mt-2 text-xs leading-5 text-slate-600">Installing. Clario will close and open again by itself. This can take a minute.</p>}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {phase === "available" && <><Button size="sm" onClick={() => void download(update, true)}><ArrowDownToLine aria-hidden="true" className="size-4" /> Update now</Button><Button variant="ghost" size="sm" onClick={dismiss}>Later</Button></>}
        {phase === "downloading" && <Button variant="outline" size="sm" onClick={() => void action("cancel_update_download")}>Cancel</Button>}
        {phase === "ready" && <><Button size="sm" onClick={() => void install(update.version)}>Restart now</Button><Button variant="ghost" size="sm" onClick={dismiss}>Later</Button></>}
        {phase === "installing" && <Button loading size="sm">Installing</Button>}
      </div>
    </>
  );
  const updateTitle = update && `Clario ${update.version} ${phase === "ready" ? "is ready" : "is available"}`;
  const showNotice = !open && update && phase !== "downloading" && (phase === "installing" || update.version !== dismissedVersion);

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
      {/* Not a modal: a background check must never take focus. It sits over the sidebar because the
          other corners hold page buttons and toasts. */}
      <div role="status">
        {showNotice && (
          <div className="update-fade fixed bottom-32 left-3 z-[120] w-62 rounded-2xl border border-slate-300 bg-panel p-4 shadow-xl shadow-slate-900/20">
            <p className="text-sm font-semibold text-slate-950">{updateTitle}</p>
            {phase === "available" && <p className="mt-1 text-xs leading-5 text-slate-600">You have version {appConfig.version}. Clario will restart when the update is done.</p>}
            {error && <p role="alert" className="mt-2 text-xs leading-5 text-red-700">{error}</p>}
            {updateSteps}
          </div>
        )}
      </div>
      {open && (
        <ModalDialog labelledBy={titleId} onClose={close} layerClassName="z-[128]" className="flex max-h-[calc(100dvh-2rem)] w-full max-w-[600px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-panel shadow-2xl">
          <header className="flex shrink-0 items-center gap-3 border-b border-slate-200 px-5 py-4">
            <div className="grid size-10 shrink-0 place-items-center rounded-xl border border-slate-200 bg-panel"><Logo className="size-7 object-contain" /></div>
            <div className="min-w-0 flex-1">
              <h2 id={titleId} className="text-base font-semibold text-slate-950">Settings & updates</h2>
              <p className="mt-0.5 text-xs text-slate-500">Clario {appConfig.version}</p>
            </div>
            <Button variant="ghost" size="sm" aria-label="Close settings" title="Close settings" disabled={phase === "installing"} onClick={close} className="size-9 p-0"><X aria-hidden="true" className="size-4" /></Button>
          </header>
          <div className="min-h-0 space-y-6 overflow-y-auto px-5 py-5">
            <section aria-labelledby="update-title">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3 id="update-title" className="text-sm font-semibold text-slate-950">Software updates</h3>
                <span className="inline-flex items-center gap-1.5 text-xs text-slate-500"><ShieldCheck aria-hidden="true" className="size-4 text-emerald-700" /> Verified updates</span>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                {!installedApp ? (
                  <p className="text-sm leading-6 text-slate-600">You can update Clario from the installed Windows app.</p>
                ) : update ? (
                  <div className="update-fade">
                    <div className="flex items-start gap-3">
                      <div className="grid size-9 shrink-0 place-items-center rounded-lg bg-emerald-100 text-emerald-700"><ArrowDownToLine aria-hidden="true" className="size-4" /></div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-950">{updateTitle}</p>
                        <p className="mt-1 text-xs text-slate-500">{megabytes(update.size)}{update.preview ? " · Early version" : ""}</p>
                      </div>
                    </div>
                    {update.notes && <details className="mt-3 rounded-lg border border-slate-200 bg-panel px-3 py-2 text-xs text-slate-600"><summary className="cursor-pointer font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-600">What's new</summary><p className="mt-2 max-h-36 overflow-y-auto whitespace-pre-wrap break-words leading-5">{plainNotes(update.notes)}</p></details>}
                    {updateSteps}
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex min-w-0 flex-1 items-center gap-3" role="status">
                      <div className={`grid size-9 shrink-0 place-items-center rounded-lg transition-colors duration-300 ${phase === "current" ? "bg-emerald-100 text-emerald-700" : "bg-slate-200 text-slate-600"}`}>
                        {phase === "current"
                          ? <CheckCircle2 key="done" aria-hidden="true" className="update-fade size-4" />
                          : <RefreshCw key="check" aria-hidden="true" className={`size-4 ${phase === "checking" ? "animate-spin" : ""}`} />}
                      </div>
                      <div key={phase} className="update-fade min-w-0">
                        <p className="text-sm font-semibold text-slate-950">{phase === "checking" ? "Checking for updates…" : phase === "current" ? "Clario is up to date" : "Check for updates"}</p>
                        <p className="mt-0.5 text-xs leading-5 text-slate-500">{phase === "checking" ? "This only takes a moment." : lastChecked ? `Last checked ${describeTime(lastChecked)}` : "Not checked yet"}</p>
                      </div>
                    </div>
                    <Button variant="outline" size="sm" disabled={phase === "checking"} onClick={() => void check(previews, autoCheck, MIN_CHECK_MS)}>{phase === "checking" ? "Checking…" : "Check now"}</Button>
                  </div>
                )}
              </div>
              {error && <p role="alert" className="mt-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
              <div className="mt-3 divide-y divide-slate-200 rounded-xl border border-slate-200">
                <Preference title="Update automatically" description="Find and download new versions while you work. Your spreadsheets are never sent." checked={autoCheck} onChange={value => { setAutoCheck(value); savePreference(autoKey, value); }} />
                <Preference title="Get early versions" description="Also tell me about test versions that are not final yet." checked={previews} disabled={busy || phase === "ready"} onChange={value => { setPreviews(value); savePreference(previewKey, value); setUpdate(null); setPhase("idle"); }} />
              </div>
              <Button className="mt-3" variant="ghost" size="sm" disabled={!installedApp} onClick={() => void action("open_release_page")}><ExternalLink aria-hidden="true" className="size-3.5" /> See all versions online</Button>
            </section>
            <section aria-labelledby="installation-title" className="border-t border-slate-200 pt-5">
              <h3 id="installation-title" className="mb-3 text-sm font-semibold text-slate-950">Files on this PC</h3>
              <div className="divide-y divide-slate-200 rounded-xl border border-slate-200">
                <div className="flex flex-wrap items-center justify-between gap-3 p-3.5">
                  <div className="flex-1"><p className="text-sm font-medium text-slate-900">Your data folder</p><p className="mt-1 text-xs text-slate-500">Your saved sessions, spreadsheets and reports.</p></div>
                  <Button size="sm" variant="outline" disabled={!installedApp} onClick={() => void action("open_data_folder")}><FolderOpen aria-hidden="true" className="size-4" /> Open folder</Button>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 p-3.5">
                  <div className="flex-1"><p className="text-sm font-medium text-slate-900">Program folder</p><p className="mt-1 text-xs text-slate-500">Where Clario itself is installed.</p></div>
                  <Button size="sm" variant="outline" disabled={!installedApp} onClick={() => void action("open_installation_folder")}><FolderOpen aria-hidden="true" className="size-4" /> Open folder</Button>
                </div>
                <div className="p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex-1"><p className="text-sm font-medium text-slate-900">Uninstall Clario</p><p className="mt-1 text-xs text-slate-500">You can keep or remove your saved sessions.</p></div>
                    <Button size="sm" variant="outline" disabled={!installedApp || busy} onClick={() => setConfirmRemove(!confirmRemove)}>Uninstall options</Button>
                  </div>
                  {confirmRemove && <div className="mt-3 rounded-lg bg-slate-50 p-3">
                    <p className="text-xs leading-5 text-slate-600">Clario will close and the uninstaller will open. {hasUnsavedSetup ? "Your unsaved setup will be lost. " : ""}You can still cancel there, and choose whether to keep your data.</p>
                    <div className="mt-3 flex gap-2"><Button variant="ghost" size="sm" onClick={() => setConfirmRemove(false)}>Cancel</Button><Button size="sm" onClick={() => void action("open_uninstaller")}>Open uninstaller</Button></div>
                  </div>}
                </div>
              </div>
            </section>
          </div>
          <footer className="shrink-0 border-t border-slate-200 px-5 py-3 text-xs leading-5 text-slate-500">Your spreadsheets, sessions and reports stay on this computer.</footer>
        </ModalDialog>
      )}
    </>
  );
}
