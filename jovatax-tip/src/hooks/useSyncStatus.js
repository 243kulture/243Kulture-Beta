// @ts-check
import { useEffect, useState } from "react";
import { getSyncStatus, subscribeSyncStatus } from "../lib/syncStatus.js";

export function useSyncStatus() {
  const [status, setStatus] = useState(() => getSyncStatus());
  useEffect(() => subscribeSyncStatus(setStatus), []);
  return status;
}
