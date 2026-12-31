import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { AppProvider, useApp } from "./AppContext";
import { Header } from "./components/Header";
import { Spinner } from "./components/icons";
import { ToastProvider } from "./components/ToastProvider";
import { getRouterBasename } from "./lib/basePath";
import { AccountPage } from "./pages/AccountPage";
import { BlindPage } from "./pages/BlindPage";
import { FindPage } from "./pages/FindPage";
import { PadPage } from "./pages/PadPage";
import { HistoryPage } from "./pages/HistoryPage";
import { LoginPage } from "./pages/LoginPage";
import { RegisterPage } from "./pages/RegisterPage";
import { SpeedPage } from "./pages/SpeedPage";

function Shell() {
  const { ready, startupError, reload } = useApp();
  const location = useLocation();
  const isAuthRoute = location.pathname === "/login" || location.pathname === "/register";
  const isPadRoute = location.pathname === "/pad";
  const page =
    location.pathname === "/history"
      ? "history"
      : location.pathname === "/find"
        ? "find"
        : location.pathname === "/blind"
          ? "blind"
          : location.pathname === "/pad"
            ? "pad"
            : location.pathname === "/"
              ? "speed"
              : "account";

  if (!ready) {
    return (
      <div className="boot-screen" data-page="speed">
        <div className="boot-mark">QBIK</div>
        <div className="boot-status">
          <Spinner />
          <span>Warming up the timer…</span>
        </div>
      </div>
    );
  }

  if (startupError) {
    return (
      <div className="boot-screen" data-page="speed">
        <div className="boot-mark">QBIK</div>
        <h1>Can't reach the timer</h1>
        <p className="boot-error">{startupError}</p>
        <button type="button" className="btn btn--accent" onClick={() => void reload()}>
          Try again
        </button>
      </div>
    );
  }

  return (
    <div className={`app${isPadRoute ? " app--pad" : ""}`} data-page={page}>
      {isAuthRoute || isPadRoute ? null : <Header />}
      <main className="app-main">
        <Routes>
          <Route path="/" element={<SpeedPage />} />
          <Route path="/pad" element={<PadPage />} />
          <Route path="/blind" element={<BlindPage />} />
          <Route path="/find" element={<FindPage />} />
          <Route path="/history" element={<HistoryPage />} />
          <Route path="/account" element={<AccountPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
  );
}

export function App() {
  return (
    <BrowserRouter basename={getRouterBasename()}>
      <ToastProvider>
        <AppProvider>
          <Shell />
        </AppProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
