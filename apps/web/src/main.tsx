import "@fontsource/barlow-condensed/latin-700.css";
import "./styles.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { listenForInstall } from "./lib/install";
import { useSettings } from "./lib/services";

listenForInstall();
// If settings cannot be read, the defaults stay in place.
void useSettings
  .getState()
  .load()
  .catch(() => {});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
