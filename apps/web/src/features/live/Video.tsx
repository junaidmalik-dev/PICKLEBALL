import { useEffect, useRef, useState } from "react";
import { FrameMeter, type Camera, type CameraProblem, type CameraState } from "@pickleball/camera-engine";
import { Button, Dialog } from "../../ui/controls";

const PROBLEMS: Record<CameraProblem, string> = {
  unsupported: "This browser cannot show the camera. Try Safari on iPhone or Chrome on Android.",
  blocked: "The camera is blocked. Allow it for this site in your browser or phone settings.",
  missing: "No camera was found.",
  busy: "The camera did not start. Close other apps that use it.",
  stopped: "The camera stopped.",
};

/** Shown before the browser asks for permission (R16, docs/PRIVACY.md §6). */
export function VideoDialog({ onStart, onClose }: { onStart: () => void; onClose: () => void }) {
  return (
    <Dialog title="Show live video" onClose={onClose}>
      <ul className="mb-4 list-disc space-y-2 pl-5 text-lg">
        <li>You see the court from this phone's camera next to the score.</li>
        <li>Nothing is recorded or sent anywhere, and there is no sound.</li>
        <li>The camera does not make calls. You still tap who won each rally.</li>
        <li>Tell everyone in view, and point it at your own court only.</li>
        <li>Turn the phone sideways for the widest view. Video uses more battery.</li>
      </ul>
      <Button look="primary" className="min-h-16 w-full" onClick={onStart}>
        Turn on camera
      </Button>
    </Dialog>
  );
}

export function VideoView({
  camera,
  state,
  className,
}: {
  camera: Camera;
  state: CameraState;
  className: string;
}) {
  const problem =
    state.status === "failed"
      ? `${PROBLEMS[state.problem]} Scoring still works.`
      : state.status === "on" && state.paused
        ? "The phone has paused the camera. Scoring still works."
        : null;
  return (
    <section
      aria-label="Live video"
      className={`relative overflow-hidden rounded-xl bg-black ${className}`}
    >
      {state.status === "on" && <Picture key={state.stream.id} stream={state.stream} />}
      <div role="status">
        {state.status === "starting" && <p className="p-3 text-lg">Starting the camera…</p>}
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

function Picture({ stream }: { stream: MediaStream }) {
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
        <span className="font-semibold">Camera on, not recording</span>
        {size && ` · ${size}`}
        {rate !== null && ` · ${rate} fps`}
      </p>
    </>
  );
}
