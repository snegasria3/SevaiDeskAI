import "@fontsource-variable/anek-tamil";
import "@fontsource-variable/noto-sans-tamil";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { WorkspaceProvider } from "./lib/workspace";
import "./styles.css";
import "./design.css";
import "./shell.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <WorkspaceProvider>
      <App />
    </WorkspaceProvider>
  </StrictMode>,
);
