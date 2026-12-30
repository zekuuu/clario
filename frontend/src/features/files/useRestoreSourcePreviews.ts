import { useEffect, useMemo, useState } from "react";
import { previewDataSource } from "../../services/fileApi";
import { hasSavedRows, previewForSavedRows, sourceSignature } from "../validation/rowSetupModel";
import { useWorkflow } from "./WorkflowContext";

/**
 * Previews are never saved, so a reopened session has rows chosen but none loaded. This loads them again,
 * one source at a time, without changing the setup. Pass a stable `onError` to show why a file could not be read.
 */
export function useRestoreSourcePreviews(onError?: (sourceId: string, message: string) => void) {
  const { dataSources, sourcePreviews, setSourcePreview } = useWorkflow();
  const [failed, setFailed] = useState<string[]>([]);

  const waiting = useMemo(
    () => dataSources.filter((source) => hasSavedRows(source) && !sourcePreviews[source.id] && !failed.includes(`${source.id}:${sourceSignature(source)}`)),
    [dataSources, failed, sourcePreviews],
  );
  const next = waiting[0];

  useEffect(() => {
    if (!next) return;
    let active = true;
    previewDataSource(next)
      .then((preview) => {
        if (active) setSourcePreview(next.id, previewForSavedRows(next, preview));
      })
      .catch((cause) => {
        if (!active) return;
        setFailed((current) => [...current, `${next.id}:${sourceSignature(next)}`]);
        onError?.(next.id, cause instanceof Error ? cause.message : "Could not load the row preview.");
      });
    return () => {
      active = false;
    };
  }, [next, onError, setSourcePreview]);

  return useMemo(() => new Set(waiting.map((source) => source.id)), [waiting]);
}
