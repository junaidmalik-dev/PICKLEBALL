import { useRegisterSW } from "virtual:pwa-register/react";
import { HistoryPage } from "./features/history/HistoryPage";
import { MatchPage } from "./features/history/MatchPage";
import { HomePage } from "./features/home/HomePage";
import { LivePage } from "./features/live/LivePage";
import { SettingsPage } from "./features/settings/SettingsPage";
import { SetupPage } from "./features/setup/SetupPage";
import { parseRoute, useHash, type Route } from "./lib/router";
import { Button } from "./ui/controls";

function pageFor(route: Route) {
  switch (route.page) {
    case "home":
      return <HomePage />;
    case "new":
      return <SetupPage key={route.matchId} matchId={route.matchId} />;
    case "history":
      return <HistoryPage />;
    case "settings":
      return <SettingsPage />;
    case "live":
      return <LivePage key={route.matchId} matchId={route.matchId} />;
    case "match":
      return <MatchPage key={route.matchId} matchId={route.matchId} />;
  }
}

export function App() {
  const hash = useHash();
  const route = parseRoute(hash);
  const {
    needRefresh: [updateReady],
    updateServiceWorker,
  } = useRegisterSW();

  return (
    <>
      {/* Never offered while a match is on screen. */}
      {updateReady && route.page !== "live" && (
        <div role="status" className="flex items-center justify-between gap-3 bg-raised p-3">
          <p>A new version is ready.</p>
          <Button look="primary" onClick={() => void updateServiceWorker(true)}>Update</Button>
        </div>
      )}
      {pageFor(route)}
    </>
  );
}
