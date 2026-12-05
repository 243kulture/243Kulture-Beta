import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./jovatax-app.jsx";
import { AuthProvider } from "./auth/AuthProvider.jsx";
import { initNativeShell, registerWebServiceWorker } from "./lib/platform.js";
import { getSupabaseAsync, isSupabaseConfigured } from "./lib/supabase.js";
import {
  DEFAULT_APP_THEME,
  applyDocumentTheme,
  loadAppTheme,
  readAppThemeSync,
} from "./ui/appTheme.js";
import "./index.css";

/* Anti-FOUC : green brand par défaut tant que le pick n’est pas chargé. */
applyDocumentTheme(readAppThemeSync() || DEFAULT_APP_THEME);

async function boot() {
  const stored = await loadAppTheme();
  const bootTheme = stored || DEFAULT_APP_THEME;
  applyDocumentTheme(bootTheme);
  if (isSupabaseConfigured()) {
    await getSupabaseAsync();
  }
  await initNativeShell();
  /* StatusBar Capacitor réécrit le style — réappliquer le thème après. */
  applyDocumentTheme(bootTheme);
  void registerWebServiceWorker();
  createRoot(document.getElementById("root")).render(
    <StrictMode>
      <AuthProvider>
        <App />
      </AuthProvider>
    </StrictMode>
  );
}

boot();
