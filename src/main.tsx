// Must initialize before App and the generated client evaluate their storage dependencies.
import "./lib/browserStorage";
import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import { captureUtms } from "./lib/utmStore";
import { installErrorTracking } from "./lib/errorLog";

// Capture UTM params from URL before React renders (persists in sessionStorage)
captureUtms();

// Rastreamento de erros do dia (JS, recursos e falhas de checkout) → painel
installErrorTracking();

const root = document.getElementById("root");
if (root) createRoot(root).render(<App />);
