import { useSyncExternalStore } from "react";

/** Hash addresses need no server rules, so the app runs on any static host. */
export type Route =
  | { page: "home" | "history" | "settings" }
  /** With a match id, the new match starts from the same players and rules. */
  | { page: "new"; matchId?: string }
  | { page: "live" | "match"; matchId: string };

export function parseRoute(hash: string): Route {
  const [page, matchId] = hash.replace(/^#\/?/, "").split("/").map(decodeURIComponent);
  if ((page === "live" || page === "match") && matchId) return { page, matchId };
  if (page === "new") return matchId ? { page, matchId } : { page };
  if (page === "history" || page === "settings") return { page };
  return { page: "home" };
}

export const link = (route: Route): string =>
  "matchId" in route && route.matchId
    ? `#/${route.page}/${encodeURIComponent(route.matchId)}`
    : route.page === "home"
      ? "#/"
      : `#/${route.page}`;

export function go(route: Route, { replace = false } = {}) {
  if (replace) location.replace(link(route));
  else location.hash = link(route);
}

const subscribe = (listener: () => void) => {
  addEventListener("hashchange", listener);
  return () => removeEventListener("hashchange", listener);
};

export const useHash = (): string => useSyncExternalStore(subscribe, () => location.hash);
