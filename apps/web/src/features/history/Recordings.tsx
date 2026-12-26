import { useCallback, useState } from "react";
import type { Recording } from "@pickleball/storage";
import { download, fileDate } from "../../lib/files";
import { isAppleMobile } from "../../lib/install";
import { storage } from "../../lib/services";
import { clock, dateText, sizeText } from "../../lib/text";
import { useLoaded } from "../../lib/useLoaded";
import { Button, Dialog } from "../../ui/controls";

interface Video extends Recording {
  file: File;
}

/** Files are made ready here, because an iPhone opens its share menu only directly after a tap. */
async function loadVideos(matchId: string): Promise<Video[]> {
  const recordings = await storage.listRecordings(matchId);
  return Promise.all(
    recordings.map(async (recording) => {
      const { startedAt, type } = recording;
      const time = new Date(startedAt).toTimeString().slice(0, 5).replace(":", "");
      const name = `pickleball-video-${fileDate(startedAt)}-${time}.${type.split("/")[1]}`;
      return { ...recording, file: new File([await storage.loadRecording(recording)], name, { type }) };
    }),
  );
}

/** iPhones put a video in Photos only through the share menu. Elsewhere it is a download. */
async function saveVideo({ file }: Video) {
  if (isAppleMobile() && navigator.canShare?.({ files: [file] })) {
    try {
      return await navigator.share({ files: [file] });
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return; // Closed by the user.
    }
  }
  download(file.name, file, file.type);
}

export function Recordings({ matchId }: { matchId: string }) {
  const load = useCallback(() => loadVideos(matchId), [matchId]);
  const { value: videos, failed, reload } = useLoaded(load);
  const [deleting, setDeleting] = useState<Video | null>(null);
  const [problem, setProblem] = useState("");

  async function remove(video: Video) {
    try {
      await storage.deleteRecording(video.id);
      await reload();
    } catch {
      setProblem("The video could not be deleted.");
    }
    setDeleting(null);
  }

  if (!failed && !videos?.length) return null;
  return (
    <section>
      <h2 className="mb-2 text-xl font-bold">Videos</h2>
      <p role="alert" className="font-semibold text-alarm">
        {failed ? "The videos of this match could not be read." : problem}
      </p>
      <p className="mb-2">
        Videos are only in this app until you save them to your phone. “Save a copy” above does not
        include them.
      </p>
      <ul className="space-y-3">
        {videos?.map((video) => {
          const label = `${dateText(video.startedAt)}, ${clock(video.durationMs)}`;
          return (
            <li key={video.id} className="rounded-lg border-2 border-line bg-white p-3">
              <p className="mb-2 font-semibold">
                {label} · {sizeText(video.bytes)}
              </p>
              <div className="flex flex-wrap gap-3">
                <Button onClick={() => void saveVideo(video)}>
                  Save video<span className="sr-only">, {label}</span>
                </Button>
                <Button look="danger" onClick={() => setDeleting(video)}>
                  Delete video<span className="sr-only">, {label}</span>
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
      {deleting && (
        <Dialog title="Delete this video?" onClose={() => setDeleting(null)}>
          <p className="mb-4">
            It is removed from this app and cannot be brought back. The match stays, and so does any
            copy you saved.
          </p>
          <Button look="danger" className="w-full" onClick={() => void remove(deleting)}>
            Delete video
          </Button>
        </Dialog>
      )}
    </section>
  );
}
