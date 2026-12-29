import { LoaderCircle } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { checkBackendHealth, restartBackend } from "../../services/apiClient";
import { Button } from "../ui/Button";
import { Logo } from "./AppShell";

// A cold start of the packaged backend is mostly antivirus scanning: ~40 s is common and 110 s has been
// measured right after an update. So this only changes the message; Clario keeps waiting.
const SLOW_START_MS = 60_000;
const POLL_INTERVAL_MS = 500;
const RECOVER_INTERVAL_MS = 5_000;

/** Shows a start-up screen until the local service answers, so the window can appear immediately. */
export function BackendGate({ children }: { children: ReactNode }) {
  const [state, setState] = useState<"starting" | "ready" | "slow">("starting");
  const [attempt, setAttempt] = useState(0);
  const [failure, setFailure] = useState("");

  useEffect(() => {
    let cancelled = false;
    const started = Date.now();
    let recovered = started;
    void (async () => {
      while (!cancelled) {
        try {
          await checkBackendHealth();
          if (!cancelled) setState("ready");
          return;
        } catch {
          if (!cancelled && Date.now() - started > SLOW_START_MS) setState("slow");
          // Does nothing while the service is still starting; starts it if it stopped or never ran.
          if (Date.now() - recovered > RECOVER_INTERVAL_MS) {
            recovered = Date.now();
            await restartBackend().catch(() => undefined);
          }
          await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  if (state === "ready") return children;

  return (
    <main className="flex min-h-screen items-center justify-center px-6">
      <div className="flex max-w-sm flex-col items-center text-center" role="status" aria-live="polite">
        <Logo className="size-12 object-contain" />
        {state === "starting" ? (
          <>
            <h1 className="mt-6 flex items-center gap-2 text-base font-semibold text-slate-900">
              <LoaderCircle aria-hidden="true" className="size-4 animate-spin text-slate-500" />
              Starting Clario…
            </h1>
            <p className="mt-2 text-sm leading-6 text-slate-500">The first start after installing can take up to a minute.</p>
          </>
        ) : (
          <>
            <h1 className="mt-6 flex items-center gap-2 text-base font-semibold text-slate-900">
              <LoaderCircle aria-hidden="true" className="size-4 animate-spin text-slate-500" />
              Still starting…
            </h1>
            <p className="mt-2 text-sm leading-6 text-slate-500">
              This is taking longer than usual. Your antivirus may be checking Clario, which can happen after an update. Clario will open by itself when it is ready.
            </p>
            {failure && <p className="mt-3 text-sm text-red-700" role="alert">{failure}</p>}
            <Button
              className="mt-5"
              onClick={() => {
                void restartBackend().then(() => {
                  setFailure("");
                  setState("starting");
                  setAttempt((value) => value + 1);
                }).catch((cause: unknown) => setFailure(String(cause)));
              }}
            >
              Try starting again
            </Button>
          </>
        )}
      </div>
    </main>
  );
}
