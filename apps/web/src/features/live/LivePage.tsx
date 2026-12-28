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
import { Ball, Icon, type IconName } from "../../ui/brand";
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
    <div className="safe-area flex min-h-dvh flex-col">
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
        <div className="mb-2 flex items-center justify-between gap-2 rounded-xl bg-card p-2 pl-3">
          <VoiceLine voice={voice} />
          <Button onClick={voice.stop}>Stop listening</Button>
        </div>
      )}

      {showVideo && phase !== "ready" && (
        <div className="mb-2 flex items-center justify-between gap-2 rounded-xl bg-card p-2 pl-3">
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
                ? "landscape:row-start-2 landscape:flex-row landscape:flex-wrap landscape:gap-x-3"
                : "landscape:row-start-1"
            }`}
          >
            <p
              className={`min-h-6 text-base leading-tight ${showVideo ? "landscape:min-h-0 landscape:text-sm" : ""}`}
              data-testid="result"
            >
              {result}
            </p>
            <VoiceLine voice={voice} />
            {!showVideo && (
              <p className="mt-1 text-base leading-tight text-muted [@media(max-height:330px)]:hidden">
                Call before the serve
              </p>
            )}
            <p
              className={`figures leading-none whitespace-nowrap ${showVideo ? "text-4xl [@media(max-height:330px)]:text-3xl" : "text-6xl [@media(max-height:330px)]:text-5xl"}`}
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
              icon="undo"
              look="bg-white text-black"
              className={showVideo ? "" : "landscape:col-span-2"}
              disabled={!folded.undoTarget}
              onClick={() => void match.run({ type: "undo" })}
            >
              Undo
            </LiveButton>
            <LiveButton icon="replay" disabled={guarded} onClick={() => endRally(null)}>
              No point
            </LiveButton>
            <LiveButton icon="video" onClick={() => (showVideo ? turnOff() : setAskVideo(true))}>
              {showVideo ? "Stop video" : "Video"}
            </LiveButton>
            <LiveButton icon="listen" onClick={() => (voice.text ? voice.stop() : setAskVoice(true))}>
              {voice.text ? "Stop listening" : "Listen"}
            </LiveButton>
            <LiveButton icon="more" onClick={() => setShowMore(true)}>
              More
            </LiveButton>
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
  icon,
  look = "bg-raised",
  className = "",
  disabled = false,
  onClick,
  children,
}: {
  icon: IconName;
  look?: string;
  className?: string;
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
      className={`flex min-h-16 min-w-16 flex-col items-center justify-center gap-1 rounded-2xl px-0.5 text-sm leading-none font-semibold ${look} ${className}`}
    >
      <Icon name={icon} />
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
  const box = (side: "left" | "right") => {
    // The receiver stands diagonally opposite, which is the same side from their own end.
    const here = servingSide(score) === side;
    const name =
      config.format.play === "doubles"
        ? playerLabel(config, names, playerOn(config, score, team, side)!)
        : here
          ? serving
            ? "Serves"
            : "Receives"
          : "";
    return (
      <div
        key={side}
        className={`relative min-w-0 rounded-lg px-1.5 py-1 ${serving && here ? "bg-white text-black" : "bg-black/30"}`}
      >
        <dt className="text-xs">{side === "left" ? "Left" : "Right"}</dt>
        <dd className="min-h-4 truncate font-semibold">{name}</dd>
        {serving && here && <Ball className="absolute -top-1.5 -right-1.5 size-6" />}
      </div>
    );
  };

  return (
    <section
      aria-labelledby={titleId}
      data-testid={`panel-${team}`}
      data-serving={serving}
      className={`relative flex min-w-0 flex-col gap-1.5 rounded-2xl p-2 landscape:row-start-1 motion-safe:transition-colors ${
        team === "a" ? "landscape:col-start-1" : "landscape:col-start-3"
      } ${showVideo ? "landscape:row-span-3" : "landscape:row-span-2"} ${
        serving ? (team === "a" ? "bg-team-a" : "bg-team-b") : "bg-card"
      }`}
    >
      <h2 id={titleId} className="flex items-center gap-2 px-1 text-lg leading-tight font-semibold">
        <span
          aria-hidden="true"
          className={`h-5 w-1 shrink-0 rounded-full ${serving ? "bg-white" : team === "a" ? "bg-bar-a" : "bg-bar-b"}`}
        />
        <span className="truncate">{label}</span>
        {serving && <span className="sr-only">, serving</span>}
      </h2>
      <div className="flex flex-1 flex-col items-center justify-center">
        <p className="score-digits" data-testid={`score-${team}`}>
          {score.points[team]}
        </p>
        {longMatch && <p className="text-sm">Games won: {score.gamesWon[team]}</p>}
      </div>
      <dl className="grid grid-cols-2 gap-1.5 text-center text-sm leading-tight">
        {box("left")}
        {box("right")}
      </dl>
      <div aria-hidden="true" className="h-12 shrink-0" />
      {/* The whole panel is the button, so it is hard to miss from any angle. */}
      <button
        type="button"
        aria-disabled={guarded}
        onClick={onWin}
        className="absolute inset-0 flex items-end rounded-2xl p-2"
      >
        <span
          className={`flex h-12 w-full items-center justify-center rounded-xl text-lg font-bold ${
            serving ? "bg-white text-black" : "bg-raised"
          }`}
        >
          Won the rally
        </span>
        <span className="sr-only">, {label}</span>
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
          <div className="mb-2 flex items-center justify-between gap-2 rounded-xl bg-white p-2 pl-3 text-black">
            <p className="text-lg font-semibold">{problem}</p>
            <Button onClick={match.dismissProblem}>OK</Button>
          </div>
        )}
      </div>
      <div role="status">
        {endsDue && (
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white p-2 pl-3 text-black">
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
        <div key={tip} className="mb-2 flex items-center justify-between gap-2 rounded-xl bg-card p-2 pl-3">
          <p>{tip}</p>
          <Button onClick={() => setDismissed([...dismissed, tip])}>OK</Button>
        </div>
      ))}
    </section>
  );
}
