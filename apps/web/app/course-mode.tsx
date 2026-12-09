import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

/** Course mode is off by default, so badges never leak into screenshots of the finished app. */
const STORAGE_KEY = "workbench:course-mode";

interface CourseModeValue {
  readonly on: boolean;
  readonly setOn: (on: boolean) => void;
}

const CourseModeContext = createContext<CourseModeValue>({ on: false, setOn: () => {} });

/** Holds the Course mode setting and keeps it in localStorage. */
export function CourseModeProvider({ children }: { readonly children: ReactNode }) {
  const [on, setOnState] = useState(false);

  // localStorage only exists in the browser, so read it in an effect, never at module scope:
  // the home page is prerendered at build time, where there's no `window`.
  useEffect(() => setOnState(localStorage.getItem(STORAGE_KEY) === "on"), []);

  const setOn = useCallback((next: boolean) => {
    setOnState(next);
    localStorage.setItem(STORAGE_KEY, next ? "on" : "off");
  }, []);

  const value = useMemo(() => ({ on, setOn }), [on, setOn]);
  return <CourseModeContext.Provider value={value}>{children}</CourseModeContext.Provider>;
}

/** Whether Course mode is on, and a setter. */
export const useCourseMode = (): CourseModeValue => useContext(CourseModeContext);
