// @ts-check
import { useEffect, useRef } from "react";
import { subscribeWorkspaceRealtime, applyRealtimeListUpdate } from "../data/realtimeSync.js";
import { resumeOfflineSync } from "../data/syncEntity.js";
import { reportEntityPhase } from "../lib/syncStatus.js";

/**
 * @param {{
 *   userId?: string|null,
 *   enabled?: boolean,
 *   dirtyIdsRef?: React.MutableRefObject<Set<string>>,
 *   setFactures?: (fn: any) => void,
 *   setDepenses?: (fn: any) => void,
 *   setDocs?: (fn: any) => void,
 *   onProfile?: (row: any) => void,
 * }} args
 */
export function useWorkspaceRealtime({
  userId,
  enabled = true,
  dirtyIdsRef,
  setFactures,
  setDepenses,
  setDocs,
  onProfile,
}) {
  const onProfileRef = useRef(onProfile);
  onProfileRef.current = onProfile;

  useEffect(() => {
    if (!enabled || !userId) return undefined;
    const dirty = dirtyIdsRef?.current || new Set();
    const sub = subscribeWorkspaceRealtime(userId, {
      onProfile: (row) => onProfileRef.current?.(row),
      onInvoice: (row, event) => {
        setFactures?.((prev) => applyRealtimeListUpdate(prev, row, event, dirty));
      },
      onExpense: (row, event) => {
        setDepenses?.((prev) => applyRealtimeListUpdate(prev, row, event, dirty));
      },
      onDocument: (row, event) => {
        setDocs?.((prev) => applyRealtimeListUpdate(prev, row, event, dirty));
      },
    });

    const onOnline = () => {
      void resumeOfflineSync({ onPhase: reportEntityPhase });
    };
    if (typeof window !== "undefined") {
      window.addEventListener("online", onOnline);
    }
    return () => {
      sub.unsubscribe();
      if (typeof window !== "undefined") {
        window.removeEventListener("online", onOnline);
      }
    };
  }, [userId, enabled, dirtyIdsRef, setFactures, setDepenses, setDocs]);
}
