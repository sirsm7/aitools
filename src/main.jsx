import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.jsx";
import ErrorBoundary from "./components/ErrorBoundary.jsx";
import { THEME_STORAGE_KEY } from "./components/ThemeToggle.jsx";
import ToastProvider from "./components/ToastProvider.jsx";

function applyInitialTheme() {
  if (typeof document === "undefined") {
    return;
  }
  let isDark = false;
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      isDark = window.localStorage.getItem(THEME_STORAGE_KEY) === "dark";
    }
  } catch {
    isDark = false;
  }
  document.documentElement.classList.toggle("dark", isDark);
}

applyInitialTheme();

const rootElement = document.getElementById("root");

if (rootElement) {
  createRoot(rootElement).render(
    <StrictMode>
      <ErrorBoundary>
        <ToastProvider>
          <App />
        </ToastProvider>
      </ErrorBoundary>
    </StrictMode>
  );
}