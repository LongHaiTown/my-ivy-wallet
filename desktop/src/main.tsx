import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/inter";
import "@fontsource-variable/jetbrains-mono";
import "./index.css";
import { App } from "./App";
import { MiniWidgetApp } from "@/components/widget/MiniWidgetApp";
import { SettingsProvider } from "@/lib/settings";
import { isWidgetWindow } from "@/lib/windowEvents";

const widgetMode = isWidgetWindow();
if (widgetMode) {
  document.documentElement.dataset.window = "widget";
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <SettingsProvider>
      {widgetMode ? <MiniWidgetApp /> : <App />}
    </SettingsProvider>
  </StrictMode>
);
