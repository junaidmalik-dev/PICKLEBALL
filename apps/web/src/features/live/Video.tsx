import { useEffect, useRef, useState } from "react";
import {
  FrameMeter,
  type Camera,
  type CameraProblem,
  type CameraState,
  type Picture,
  type Recorder,
  type RecorderState,
} from "@pickleball/camera-engine";
import { clock, sizeText } from "../../lib/text";
import { Button, Choice, Dialog } from "../../ui/controls";

const PROBLEMS: Record<CameraProblem, string> = {
  unsupported: "This browser cannot show the camera. Try Safari on iPhone or Chrome on Android.",
  blocked: "The camera or microphone is blocked. Allow it for this site in your browser or phone settings.",
  missing: "No camera was found.",
  busy: "The camera did not start. Close other apps that use it.",
  stopped: "The camera stopped.",
};

/** Shown before the browser asks for permission (R16, docs/PRIVACY.md §6). */
export function VideoDialog({
  onStart,
  onClose,
}: {
  onStart: (options: { picture: Picture; sound: boolean }) => void;
  onClose: () => void;
}) {
  const [picture, setPicture] = useState<Picture>("sharp");
  const [sound, setSound] = useState(false);
  return (
    <Dialog title="Show live video" onClose={onClose}>
      <ul className="mb-4 list-disc space-y-2 pl-5 text-lg">
        <li>You see the court from this phone's camera next to the score.</li>
        <li>
          Nothing is recorded unless you tap Record. Videos stay on this phone, and use about 60
          MB a minute.
        </li>
        <li>The camera does not make calls. You still tap who won each rally.</li>
        <li>Tell everyone nearby if you will record, and point it at your own court only.</li>
        <li>Turn the phone sideways for the widest view. Video uses more battery.</li>
      </ul>
      <div className="mb-4">
        <Choice
          legend="Sound in recordings"
          value={sound ? "on" : "off"}
          options={[
            { value: "off", label: "Off" },
            { value: "on", label: "On" },
          ]}
          onChange={(value) => setSound(value === "on")}
        />
        <p className="mt-1">On uses the microphone, which can pick up people talking nearby.</p>
      </div>
      <div className="mb-4">
        <Choice
          legend="Picture"
          value={picture}
          options={[
            { value: "sharp", label: "Sharper" },
            { value: "smooth", label: "Smoother" },
          ]}
          onChange={setPicture}
        />
        <p className="mt-1">Smoother tries for 60 frames a second in a smaller picture.</p>
      </div>
      <Button look="primary" className="min-h-16 w-full" onClick={() => onStart({ picture, sound })}>
        Turn on camera
      </Button>
    </Dialog>
  );
}

export function VideoView({
  camera,
  state,
  recorder,
  recording,
  className,
}: {
  camera: Camera;
  state: CameraState;
  recorder: Recorder;
  recording: RecorderState;
  className: string;
}) {
  const problem =
    state.status === "failed"
      ? `${PROBLEMS[state.problem]} Scoring still works.`
      : state.status === "on" && state.paused
        ? "The phone has paused the camera. Scoring still works."
        : null;
  const message =
    state.status !== "on" || recording.status === "recording"
      ? null
      : recording.result === "saved"
        ? "Video saved. Find it under Match history."
        : recording.result === "failed"
          ? "Recording stopped. The phone may be out of space. Any part already saved is under Match history."
          : state.smoothRefused
            ? "This browser did not allow 60 fps, so you have the sharper picture."
            : null;
  return (
    <section
      aria-label="Live video"
      className={`relative overflow-hidden rounded-xl bg-black ${className}`}
    >
      {state.status === "on" && (
        <>
          <Feed key={state.stream.id} stream={state.stream} sound={state.sound} recording={recording} />
          {recorder.supported && !state.paused && (
            <button
              type="button"
              onClick={() =>
                recording.status === "recording" ? recorder.stop() : recorder.start(state.stream)
              }
              className="absolute right-1 bottom-1 min-h-16 min-w-16 rounded-lg border-2 border-white bg-ink px-2 text-base leading-tight font-semibold"
            >
              {recording.status === "recording" ? (
                <>
                  Stop <br />
                  recording
                </>
              ) : (
                "Record"
              )}
            </button>
          )}
        </>
      )}
      <div role="status">
        {state.status === "starting" && <p className="p-3 text-lg">Starting the camera…</p>}
        {message && (
          <p className="absolute bottom-1 left-1 mr-28 rounded-md bg-ink px-2 py-0.5 text-sm">{message}</p>
        )}
        {problem && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 overflow-y-auto bg-ink p-2 text-center">
            <p className="text-base leading-tight font-semibold">{problem}</p>
            <Button onClick={() => void camera.start()}>Try again</Button>
          </div>
        )}
      </div>
    </section>
  );
}

function Feed({
  stream,
  sound,
  recording,
}: {
  stream: MediaStream;
  sound: boolean;
  recording: RecorderState;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const [size, setSize] = useState("");
  const [rate, setRate] = useState<number | null>(null);

  useEffect(() => {
    const video = ref.current!;
    video.srcObject = stream;
    // Phones pause the video when the app is left, and may not start it again.
    const play = () => {
      if (document.visibilityState === "visible") void video.play().catch(() => {});
    };
    play();
    document.addEventListener("visibilitychange", play);

    const meter = new FrameMeter();
    let callback = 0;
    const onFrame: VideoFrameRequestCallback = (now, { presentedFrames }) => {
      const measured = meter.add(now, presentedFrames);
      if (measured !== null) setRate(Math.round(measured));
      callback = video.requestVideoFrameCallback(onFrame);
    };
    const canMeasure = "requestVideoFrameCallback" in video;
    if (canMeasure) callback = video.requestVideoFrameCallback(onFrame);
    return () => {
      document.removeEventListener("visibilitychange", play);
      if (canMeasure) video.cancelVideoFrameCallback(callback);
      video.srcObject = null;
    };
  }, [stream]);

  return (
    <>
      <video
        ref={ref}
        aria-label="Court, from this phone's camera"
        autoPlay
        muted
        playsInline
        // Fires at the start and whenever the phone is turned.
        onResize={({ currentTarget: { videoWidth, videoHeight } }) =>
          setSize(`${videoWidth}×${videoHeight}`)
        }
        className="absolute inset-0 size-full object-contain"
      />
      <p className="absolute top-1 left-1 rounded-md bg-ink px-2 py-0.5 text-sm" data-testid="video-info">
        {recording.status === "recording" ? (
          <span className="font-semibold">
            <span aria-hidden="true" className="mr-1 inline-block size-2.5 rounded-full bg-red-500" />
            Recording{sound && " with sound"} {clock(recording.durationMs)} · {sizeText(recording.bytes)}
          </span>
        ) : (
          <span className="font-semibold">
            {sound ? "Camera and microphone on" : "Camera on"}, not recording
          </span>
        )}
        {size && ` · ${size}`}
        {rate !== null && ` · ${rate} fps`}
      </p>
    </>
  );
}
