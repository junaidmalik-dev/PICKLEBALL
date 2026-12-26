import "@fontsource/barlow-condensed/latin-700.css";
import "../styles.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { SyncPage } from "./SyncPage";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <SyncPage />
  </StrictMode>,
);
