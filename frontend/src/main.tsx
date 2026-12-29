import "@fontsource-variable/inter";
import "@fontsource-variable/noto-sans-tamil";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { WorkspaceProvider } from "./lib/workspace";
import "./styles/base.css";
import "./styles/layout.css";
import "./styles/agent.css";
import "./styles/form.css";
import "./styles/pages.css";
import "./styles/tools.css";
import "./styles/landing.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <WorkspaceProvider>
      <App />
    </WorkspaceProvider>
  </StrictMode>,
);
