export type VoiceStatus = "checking" | "ready" | "unavailable";

/** The part of the browser's speech API that is used, so tests can stand in for it. */
export interface SpeechPort {
  synth: Pick<SpeechSynthesis, "speak" | "cancel" | "getVoices" | "resume"> &
    Pick<EventTarget, "addEventListener">;
  createUtterance: (text: string) => SpeechSynthesisUtterance;
}

export function browserSpeech(): SpeechPort | null {
  if (typeof speechSynthesis === "undefined" || typeof SpeechSynthesisUtterance === "undefined") {
    return null;
  }
  return { synth: speechSynthesis, createUtterance: (text) => new SpeechSynthesisUtterance(text) };
}

/** Browsers may load voices late. After this long with none, report that there is no voice. */
const VOICE_WAIT_MS = 3000;

export class Speaker {
  status: VoiceStatus = "checking";
  enabled = true;
  private voice: SpeechSynthesisVoice | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private unlocked = false;
  /** Kept so that the browser cannot discard an utterance while it is being spoken. */
  private current: SpeechSynthesisUtterance | null = null;

  constructor(
    private port: SpeechPort | null,
    private onStatus: (status: VoiceStatus) => void = () => {},
  ) {
    if (!port) {
      this.status = "unavailable";
      return;
    }
    port.synth.addEventListener("voiceschanged", () => this.findVoice());
    this.findVoice();
    if (!this.voice) {
      setTimeout(() => {
        if (!this.voice) this.setStatus("unavailable");
      }, VOICE_WAIT_MS);
    }
  }

  private setStatus(status: VoiceStatus) {
    this.status = status;
    this.onStatus(status);
  }

  /** Only voices that run on the phone, so names never go to a speech server. */
  private findVoice() {
    const local = this.port!.synth.getVoices().filter((voice) => voice.localService);
    const english = local.filter((voice) => /^en\b/i.test(voice.lang));
    this.voice =
      english.find((voice) => voice.default) ??
      english.find((voice) => /^en[-_]US/i.test(voice.lang)) ??
      english[0] ??
      null;
    if (this.voice) this.setStatus("ready");
    else if (this.status === "ready") this.setStatus("unavailable");
  }

  /** iPhones allow later speech only after some speech started directly from a tap. */
  unlock() {
    if (this.unlocked || !this.enabled || !this.port || !this.voice) return;
    this.unlocked = true;
    const silent = this.port.createUtterance(" ");
    silent.volume = 0;
    silent.voice = this.voice;
    this.port.synth.speak(silent);
  }

  /** Replaces anything waiting or being spoken: an old score is worse than none. */
  announce(text: string, delayMs = 0) {
    this.stop();
    if (!this.enabled || !this.port || !text) return;
    this.timer = setTimeout(() => this.speak(text), delayMs);
  }

  private speak(text: string) {
    if (!this.enabled || !this.port || !this.voice) return;
    const utterance = this.port.createUtterance(text);
    utterance.voice = this.voice;
    utterance.lang = this.voice.lang;
    this.current = utterance;
    utterance.onend = () => {
      if (this.current === utterance) this.current = null;
    };
    this.port.synth.resume();
    this.port.synth.speak(utterance);
  }

  stop() {
    clearTimeout(this.timer);
    // Cancelling when idle can swallow the next utterance in some browsers.
    if (this.current) this.port?.synth.cancel();
    this.current = null;
  }

  setEnabled(enabled: boolean) {
    this.enabled = enabled;
    if (!enabled) this.stop();
  }
}
