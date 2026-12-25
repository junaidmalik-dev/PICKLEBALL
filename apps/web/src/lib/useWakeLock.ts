import { useEffect, useState } from "react";

/** Keeps the screen on while mounted. Returns false when the browser cannot or will not. */
export function useWakeLock(): boolean {
  const [works, setWorks] = useState(() => "wakeLock" in navigator);

  useEffect(() => {
    if (!("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let stopped = false;
    const acquire = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const acquired = await navigator.wakeLock.request("screen");
        if (stopped) void acquired.release();
        else lock = acquired;
        setWorks(true);
      } catch {
        if (document.visibilityState === "visible") setWorks(false);
      }
    };
    // The browser drops the lock whenever the page is hidden.
    document.addEventListener("visibilitychange", acquire);
    void acquire();
    return () => {
      stopped = true;
      document.removeEventListener("visibilitychange", acquire);
      void lock?.release();
    };
  }, []);

  return works;
}
