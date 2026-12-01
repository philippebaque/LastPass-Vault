import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { QuickSearch } from "./components/QuickSearch";
import { I18nProvider } from "./i18n";
import "./styles.css";

const view = new URLSearchParams(window.location.search).get("view");

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <I18nProvider>
      {view === "quick-search" ? <QuickSearch /> : <App />}
    </I18nProvider>
  </React.StrictMode>,
);
