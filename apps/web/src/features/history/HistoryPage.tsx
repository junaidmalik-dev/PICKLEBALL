import { listMatches } from "../../lib/services";
import { useLoaded } from "../../lib/useLoaded";
import { Page } from "../../ui/controls";
import { MatchList } from "./MatchList";

export function HistoryPage() {
  const { value: matches, failed } = useLoaded(listMatches);
  return (
    <Page title="Match history">
      {failed && <p role="alert">Your matches could not be read. Reload the page to try again.</p>}
      {matches?.length === 0 && <p>No matches yet. They appear here as soon as you start one.</p>}
      {matches && <MatchList matches={matches} />}
      <p>
        <a href="#/settings" className="inline-flex min-h-12 items-center underline">
          Save a copy, import or delete
        </a>
      </p>
    </Page>
  );
}
