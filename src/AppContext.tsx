import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { api } from "./api";
import { computeStats } from "../shared/stats";
import type {
  CurrentSessionDto,
  MeDto,
  SolveDto,
  StatsDto,
} from "../shared/types";

interface AppContextValue {
  ready: boolean;
  startupError: string | null;
  me: MeDto | null;
  currentSession: CurrentSessionDto | null;
  solves: SolveDto[];
  stats: StatsDto;
  reload(): Promise<void>;
  addSolve(solve: SolveDto): void;
  updateSolve(solve: SolveDto): void;
  removeSolve(id: string): void;
  applySessionReset(session: CurrentSessionDto, solves: SolveDto[]): void;
  logout(): Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [startupError, setStartupError] = useState<string | null>(null);
  const [me, setMe] = useState<MeDto | null>(null);
  const [currentSession, setCurrentSession] = useState<CurrentSessionDto | null>(null);
  const [solves, setSolves] = useState<SolveDto[]>([]);

  const reload = useCallback(async () => {
    setStartupError(null);
    try {
      await api.ensureGuest();
      const bootstrap = await api.bootstrap();
      setMe(bootstrap.me);
      setCurrentSession(bootstrap.currentSession);
      setSolves(bootstrap.solves);
      setReady(true);
    } catch (error) {
      setStartupError(error instanceof Error ? error.message : "Could not reach the Qbik server.");
      setReady(true);
    }
  }, []);

  const startedRef = useRef(false);
  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    void reload();
  }, [reload]);

  const addSolve = useCallback((solve: SolveDto) => {
    setSolves((current) => [...current, solve]);
    setCurrentSession((current) =>
      current ? { ...current, solveCount: current.solveCount + 1 } : current,
    );
  }, []);

  const updateSolve = useCallback((solve: SolveDto) => {
    setSolves((current) => current.map((item) => (item.id === solve.id ? solve : item)));
  }, []);

  const removeSolve = useCallback((id: string) => {
    setSolves((current) => current.filter((item) => item.id !== id));
    setCurrentSession((current) =>
      current ? { ...current, solveCount: Math.max(0, current.solveCount - 1) } : current,
    );
  }, []);

  const applySessionReset = useCallback((session: CurrentSessionDto, nextSolves: SolveDto[]) => {
    setCurrentSession(session);
    setSolves(nextSolves);
  }, []);

  const logout = useCallback(async () => {
    await api.logout();
    await reload();
  }, [reload]);

  const stats = useMemo(() => computeStats(solves), [solves]);
  const value = useMemo<AppContextValue>(
    () => ({
      ready,
      startupError,
      me,
      currentSession,
      solves,
      stats,
      reload,
      addSolve,
      updateSolve,
      removeSolve,
      applySessionReset,
      logout,
    }),
    [
      ready,
      startupError,
      me,
      currentSession,
      solves,
      stats,
      reload,
      addSolve,
      updateSolve,
      removeSolve,
      applySessionReset,
      logout,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const value = useContext(AppContext);
  if (!value) throw new Error("useApp must be used inside AppProvider");
  return value;
}
