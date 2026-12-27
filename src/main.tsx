import { createRoot } from "react-dom/client";
import { StrictMode } from "react";
import App from "./App";
import { MotionProvider } from "./components/Motion";
import { ConfirmProvider } from "./components/Controls";
import "./styles.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <MotionProvider><ConfirmProvider><App /></ConfirmProvider></MotionProvider>
  </StrictMode>,
);
