import { browserSpeech, Speaker, type VoiceStatus } from "@pickleball/audio";
import { summarize } from "@pickleball/match-state";
import { DEFAULT_SETTINGS, Storage, type Settings } from "@pickleball/storage";
import { create } from "zustand";

export const storage = new Storage(summarize);

export const listMatches = () => storage.listMatches();
export const exportMatches = (matchIds?: readonly string[]) =>
  storage.exportFile(Date.now(), matchIds);

interface SettingsState extends Settings {
  voice: VoiceStatus;
  load: () => Promise<void>;
  save: <K extends keyof Settings>(key: K, value: Settings[K]) => Promise<void>;
}

export const useSettings = create<SettingsState>()((set) => ({
  ...DEFAULT_SETTINGS,
  voice: "checking",
  load: async () => {
    const settings = await storage.loadSettings();
    speaker.setEnabled(settings.sound);
    set(settings);
  },
  save: async (key, value) => {
    // A preference takes effect even if the phone cannot store it.
    if (key === "sound") speaker.setEnabled(value);
    set({ [key]: value });
    await storage.saveSetting(key, value).catch(() => {});
  },
}));

export const speaker = new Speaker(browserSpeech(), (voice) => useSettings.setState({ voice }));
useSettings.setState({ voice: speaker.status });
