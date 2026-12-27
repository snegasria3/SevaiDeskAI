import "@fontsource-variable/inter";
import "@fontsource-variable/noto-sans-tamil";
import { createRoot } from "react-dom/client";
import "../src/styles/base.css";
import "./panel.css";
import { MicPage } from "./MicPage";
import { Panel } from "./Panel";

const mic = new URLSearchParams(location.search).has("mic");
createRoot(document.getElementById("root")!).render(
  mic ? <MicPage /> : <Panel />,
);
