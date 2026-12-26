import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useStore } from "zustand";
import { Camera, Recorder } from "@pickleball/camera-engine";
import { playerLabel, teamLabel, type FoldedMatch, type Names } from "@pickleball/match-state";
import { playerOn, servingSide } from "@pickleball/scoring-engine";
import type { TeamId } from "@pickleball/types";
import { speaker, storage, useSettings } from "../../lib/services";
import { callText, outcomeText, resultText, serverText } from "../../lib/text";
import { newId } from "../../lib/id";
import { useWakeLock } from "../../lib/useWakeLock";
import { Button, Heading, Page } from "../../ui/controls";
import { GameOver, NextGame } from "./GameOver";
import { useVoice, VoiceDialog, VoiceLine, VoiceStatus } from "./listening/Voice";
import { createMatchStore, type MatchStore } from "./matchStore";
import { MoreDialog } from "./MoreDialog";
import { TimeoutView } from "./TimeoutView";
import { VideoDialog, VideoView } from "./Video";

export function LivePage({ matchId }: { matchId: string }) {
  const match = useMemo(
    () =>
      createMatchStore(matchId, {
        storage,
        announce: (text, delay) => speaker.announce(text, delay),
      }),
    [matchId],
  );
  const { status, folded, names } = useStore(match.store);
  useEffect(() => {
    void match.load();
    return () => speaker.stop();
  }, [match]);

  if (status === "loading") return <p className="p-6 text-xl">Loading…</p>;
  if (status !== "ready" || !folded) {
    return (
      <Page title="Match not available">
        <p>
          {status === "missing"
            ? "This match is not on this phone. It may have been deleted."
            : "This match could not be read. Nothing has been changed or deleted."}
        </p>
      </Page>
    );
  }
  return <Live match={match} folded={folded} names={names} />;
}

function Live({ match, folded, names }: { match: MatchStore; folded: FoldedMatch; names: Names }) {
  const { state } = folded;
  const { config, phase } = state;
  const { problem, guarded } = useStore(match.store);
  const [showMore, setShowMore] = useState(false);
  const [askVideo, setAskVideo] = useState(false);
  const [askVoice, setAskVoice] = useState(false);
  const [camera] = useState(() => new Camera(navigator.mediaDevices));
  const video = useSyncExternalStore(camera.subscribe, camera.getState);
  const [recorder] = useState(
    () =>
      new Recorder((start) => {
        const recording = { ...start, id: newId(), matchId: folded.state.matchId };
        return (piece) => storage.appendRecording(recording, piece);
      }),
  );
  const recording = useSyncExternalStore(recorder.subscribe, recorder.getState);
  const [turnOff] = useState(() => () => {
    recorder.stop();
    camera.stop();
  });
  const voice = useVoice(match, folded, video);
  const showVideo = video.status !== "off";
  const over = phase === "match_over" || phase === "closed";
  useEffect(() => {
    if (over) turnOff();
    return turnOff;
  }, [turnOff, over]);
  const title = `${teamLabel(config, "a")} v ${teamLabel(config, "b")}`;
  const result = resultText(folded, names);

  const endRally = (winner: TeamId | null) => {
    speaker.unlock();
    if (guarded || !folded.nextRallyId) return;
    void match.run({ type: "end_rally", rallyId: folded.nextRallyId, winner });
  };

  return (
    <div className="on-dark safe-area flex min-h-dvh flex-col bg-ink text-white">
      <header className="sr-only">
        <Heading className="sr-only">{title}</Heading>
      </header>
      {/* One polite announcement per change, for screen readers. */}
      <p className="sr-only" role="status">
        {phase === "ready"
          ? `${result}. ${callText(state)}. ${serverText(state, names)}.`
          : (outcomeText(state) ?? result)}
      </p>
      <Notices match={match} problem={problem} endsDue={state.endChange === "due"} />
      <VoiceStatus voice={voice} />
      {voice.text && phase !== "ready" && (
        <div className="mb-2 flex items-center justify-between gap-2 rounded-lg border border-white p-2">
          <VoiceLine voice={voice} />
          <Button onClick={voice.stop}>Stop voice</Button>
        </div>
      )}

      {showVideo && phase !== "ready" && (
        <div className="mb-2 flex items-center justify-between gap-2 rounded-lg border border-white p-2">
          <p>
            The camera is on{recording.status === "recording" && " and recording"}. Video returns when
            play does.
          </p>
          <Button onClick={turnOff}>Stop video</Button>
        </div>
      )}
      {phase === "paused" && <TimeoutView match={match} state={state} />}
      {phase === "game_over" && <NextGame match={match} state={state} names={names} />}
      {over && <GameOver match={match} state={state} />}
      {phase === "ready" && (
        <main
          className={`grid flex-1 grid-cols-2 gap-2 ${
            showVideo
              ? "video-digits grid-rows-[auto_auto_1fr_auto] landscape:grid-cols-[minmax(8.5rem,22vw)_1fr_minmax(8.5rem,22vw)] landscape:grid-rows-[1fr_auto_auto]"
              : "grid-rows-[auto_1fr_auto] landscape:grid-cols-[1fr_minmax(13rem,22vw)_1fr] landscape:grid-rows-[1fr_auto]"
          }`}
        >
          {showVideo && (
            <VideoView
              camera={camera}
              recorder={recorder}
              recording={recording}
              state={video}
              className="col-span-2 h-[26dvh] landscape:col-span-1 landscape:col-start-2 landscape:row-start-1 landscape:h-auto"
            />
          )}
          <div
            aria-hidden="true"
            className={`col-span-2 flex flex-col items-center justify-center text-center landscape:col-span-1 landscape:col-start-2 ${
              showVideo
                ? "landscape:row-start-2 landscape:flex-row landscape:flex-wrap landscape:gap-x-4"
                : "landscape:row-start-1"
            }`}
          >
            <p className="min-h-6 text-base leading-tight" data-testid="result">
              {result}
            </p>
            <VoiceLine voice={voice} />
            <p
              className={`font-score leading-none font-bold whitespace-nowrap ${showVideo ? "text-4xl" : "text-5xl"}`}
              data-testid="call"
            >
              {callText(state)}
            </p>
            <p className="mt-1 text-lg leading-tight break-words" data-testid="server">
              {serverText(state, names)}
            </p>
          </div>
          <TeamPanel team="a" {...{ folded, names, guarded, showVideo }} onWin={() => endRally("a")} />
          <TeamPanel team="b" {...{ folded, names, guarded, showVideo }} onWin={() => endRally("b")} />
          <div
            className={`col-span-2 grid grid-cols-3 gap-1 min-[360px]:grid-cols-5 min-[376px]:gap-2 landscape:col-span-1 landscape:col-start-2 ${
              showVideo ? "landscape:row-start-3" : "landscape:row-start-2 landscape:grid-cols-3"
            }`}
          >
            <LiveButton
              disabled={!folded.undoTarget}
              onClick={() => void match.run({ type: "undo" })}
            >
              Undo
            </LiveButton>
            <LiveButton disabled={guarded} onClick={() => endRally(null)}>
              Replay
            </LiveButton>
            <LiveButton onClick={() => (showVideo ? turnOff() : setAskVideo(true))}>
              {showVideo ? "Stop video" : "Video"}
            </LiveButton>
            <LiveButton onClick={() => (voice.text ? voice.stop() : setAskVoice(true))}>
              {voice.text ? "Stop voice" : "Voice"}
            </LiveButton>
            <LiveButton onClick={() => setShowMore(true)}>More</LiveButton>
          </div>
        </main>
      )}
      {askVideo && phase === "ready" && (
        <VideoDialog
          onStart={(options) => {
            setAskVideo(false);
            void camera.start(options);
          }}
          onClose={() => setAskVideo(false)}
        />
      )}
      {askVoice && phase === "ready" && (
        <VoiceDialog
          serverNumber={state.score!.serverNumber !== null}
          onStart={() => {
            setAskVoice(false);
            voice.start();
          }}
          onClose={() => setAskVoice(false)}
        />
      )}
      {showMore && phase === "ready" && (
        <MoreDialog match={match} folded={folded} names={names} onClose={() => setShowMore(false)} />
      )}
    </div>
  );
}

/** aria-disabled keeps keyboard focus in place while the button ignores taps. */
function LiveButton({
  disabled = false,
  onClick,
  children,
}: {
  disabled?: boolean;
  onClick: () => void;
  children: string;
}) {
  return (
    <button
      type="button"
      aria-disabled={disabled}
      onClick={() => {
        if (!disabled) onClick();
      }}
      className="min-h-16 min-w-16 rounded-lg border-2 border-white bg-ink px-1 text-base leading-tight font-semibold text-white"
    >
      {children}
    </button>
  );
}

function TeamPanel({
  team,
  folded,
  names,
  guarded,
  showVideo,
  onWin,
}: {
  team: TeamId;
  folded: FoldedMatch;
  names: Names;
  guarded: boolean;
  showVideo: boolean;
  onWin: () => void;
}) {
  const { config } = folded.state;
  const score = folded.state.score!;
  const serving = score.servingTeam === team;
  const label = teamLabel(config, team);
  const titleId = `team-${team}`;
  const longMatch = config.format.bestOf > 1;

  /** Who stands on each side, as that team sees the court. */
  const sides = (["left", "right"] as const).map((side) => {
    if (config.format.play === "doubles") {
      const player = playerOn(config, score, team, side)!;
      return { side, name: playerLabel(config, names, player), serves: player === score.serverId };
    }
    // The receiver stands diagonally opposite, which is the same side from their own end.
    const here = servingSide(score) === side;
    return { side, name: here ? (serving ? "Serves" : "Receives") : "", serves: here && serving };
  });

  return (
    <section
      aria-labelledby={titleId}
      data-testid={`panel-${team}`}
      data-serving={serving}
      className={`flex min-w-0 flex-col gap-1 rounded-xl p-2 landscape:row-start-1 motion-safe:transition-colors ${
        team === "a" ? "landscape:col-start-1" : "landscape:col-start-3"
      } ${showVideo ? "landscape:row-span-3" : "landscape:row-span-2"} ${serving ? "bg-ball text-ink" : "bg-court text-white"}`}
    >
      <div className="flex min-h-7 items-start justify-between gap-2">
        <h2 id={titleId} className="line-clamp-2 min-w-0 text-lg leading-tight font-semibold break-words landscape:line-clamp-1">
          {label}
        </h2>
        {serving && (
          <span className="flex shrink-0 items-center gap-1 rounded-full bg-ink px-2 py-0.5 text-sm font-semibold text-white">
            <span aria-hidden="true" className="size-2 rounded-full bg-ball" />
            Serving
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col items-center justify-center">
        <p className="score-digits" data-testid={`score-${team}`}>
          {score.points[team]}
        </p>
        {longMatch && <p className="text-base">Games won: {score.gamesWon[team]}</p>}
      </div>
      <dl className="grid grid-cols-2 gap-1 text-center text-sm leading-tight">
        {sides.map(({ side, name, serves }) => (
          <div
            key={side}
            className={`min-w-0 rounded-md border px-1 py-1 ${
              serves ? "border-ink bg-white text-ink" : "border-current"
            }`}
          >
            <dt className="text-xs">{side === "left" ? "Left" : "Right"}</dt>
            <dd className="min-h-4 truncate font-semibold">{name}</dd>
          </div>
        ))}
      </dl>
      <button
        type="button"
        aria-disabled={guarded}
        onClick={onWin}
        className={`min-h-16 rounded-lg px-2 text-xl font-bold ${
          serving ? "bg-ink text-white" : "bg-white text-ink"
        }`}
      >
        Won the rally<span className="sr-only">, {label}</span>
      </button>
    </section>
  );
}

function Notices({
  match,
  problem,
  endsDue,
}: {
  match: MatchStore;
  problem: string | null;
  endsDue: boolean;
}) {
  const awake = useWakeLock();
  const { sound, voice } = useSettings();
  const [dismissed, setDismissed] = useState<readonly string[]>([]);

  const tips = [
    !awake && "This browser cannot keep the screen on. Set your phone's auto-lock to a longer time.",
    sound && voice === "unavailable" && "This phone has no offline voice, so calls are shown on screen only.",
  ].filter((tip): tip is string => typeof tip === "string" && !dismissed.includes(tip));

  return (
    <section aria-label="Notices">
      <div role="alert">
        {problem && (
          <div className="mb-2 flex items-center justify-between gap-2 rounded-lg bg-white p-2 text-ink">
            <p className="text-lg font-semibold">{problem}</p>
            <Button onClick={match.dismissProblem}>OK</Button>
          </div>
        )}
      </div>
      <div role="status">
        {endsDue && (
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white p-2 text-ink">
            <p className="text-lg font-semibold">Time to change ends. The score stays the same.</p>
            <div className="flex flex-1 justify-end gap-2">
              <Button look="primary" onClick={() => void match.run({ type: "answer_ends", changed: true })}>
                Changed
              </Button>
              <Button onClick={() => void match.run({ type: "answer_ends", changed: false })}>
                Not changing
              </Button>
            </div>
          </div>
        )}
      </div>
      {tips.map((tip) => (
        <div key={tip} className="mb-2 flex items-center justify-between gap-2 rounded-lg border border-white p-2">
          <p>{tip}</p>
          <Button onClick={() => setDismissed([...dismissed, tip])}>OK</Button>
        </div>
      ))}
    </section>
  );
}
