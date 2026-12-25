import { create } from "zustand";

interface InstallPrompt extends Event {
  prompt: () => Promise<unknown>;
}

export const useInstall = create<{ prompt: InstallPrompt | null }>()(() => ({ prompt: null }));

export function listenForInstall() {
  addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    useInstall.setState({ prompt: event as InstallPrompt });
  });
  addEventListener("appinstalled", () => useInstall.setState({ prompt: null }));
}

export const isInstalled = () =>
  matchMedia("(display-mode: standalone)").matches ||
  (navigator as { standalone?: boolean }).standalone === true;

/** iPhones install only through the share menu. iPads report themselves as Macs. */
export const isAppleMobile = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.userAgent.includes("Macintosh") && navigator.maxTouchPoints > 1);
