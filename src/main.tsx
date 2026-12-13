import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { AppProviders } from "@/app/providers";
import { AppRouter } from "@/app/router";
import "@/styles/globals.css";
import "@/styles/cp4.css";
import "@/styles/inventory.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <AppProviders restoreSession>
      <AppRouter />
    </AppProviders>
  </StrictMode>,
);
