import { useCallback, useEffect, useState } from "react";

/** Loads something from storage, and can load it again. `load` must keep its identity. */
export function useLoaded<T>(load: () => Promise<T>) {
  const [result, setResult] = useState<{ value: T | null; failed: boolean }>({
    value: null,
    failed: false,
  });
  const reload = useCallback(
    () =>
      load().then(
        (value) => setResult({ value, failed: false }),
        () => setResult({ value: null, failed: true }),
      ),
    [load],
  );
  useEffect(() => void reload(), [reload]);
  return { ...result, reload };
}
