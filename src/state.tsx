import {
  createContext,
  useContext,
  useLayoutEffect,
  useReducer,
  useRef,
  type Dispatch,
  type ReactNode,
} from "react";
import { z } from "zod";
import { hasGrade, type Catalog, type Grades, type Subject } from "./grades.ts";
import { calculate, type Calculation } from "./api.ts";

const storageKey = "devmedias:v1";
const subjectDataSchema = z.object({
  grades: z.record(z.string(), z.string()),
  revision: z.number(),
  mean: z.object({ value: z.number(), revision: z.number() }).optional(),
});
const persistedSchema = z.object({
  version: z.literal(1),
  course: z.string(),
  year: z.number(),
  selected: z.array(z.string()),
  customOrder: z.boolean().optional(),
  subjects: z.record(z.string(), subjectDataSchema),
});
type Persisted = z.infer<typeof persistedSchema>;
type State = {
  data: Persisted;
  epoch: number;
  persist: boolean;
  completed: Record<string, number>;
  pendingMeans: Record<string, boolean>;
  meanErrors: Record<string, string | undefined>;
};
type Action =
  | { type: "context"; course: string; year: number }
  | { type: "add"; codes: string[] }
  | { type: "remove"; code: string }
  | { type: "reorder"; codes: string[] }
  | {
      type: "grades";
      code: string;
      grades: Grades;
      pending: boolean;
    }
  | { type: "meanStarted"; code: string }
  | {
      type: "mean";
      code: string;
      result: { value: number } | { error: string };
      revision: number;
      epoch: number;
      request: number;
    }
  | { type: "reset" };

export function yearsFor(catalog: Catalog, course: string) {
  return [
    ...new Set(
      catalog.list.flatMap((s) =>
        s.courses[course] === undefined ? [] : [s.courses[course]],
      ),
    ),
  ].sort((a, b) => a - b);
}
function defaultSelection(catalog: Catalog, course: string, year: number) {
  return catalog.list
    .filter((s) => s.courses[course] === year)
    .map((s) => s.code);
}
function initialData(catalog: Catalog): Persisted {
  const course = Object.keys(catalog.names)[0] ?? "";
  const year = yearsFor(catalog, course)[0] ?? 0;
  return {
    version: 1,
    course,
    year,
    selected: defaultSelection(catalog, course, year),
    subjects: {},
  };
}
function restore(catalog: Catalog): State {
  let data = initialData(catalog);
  try {
    const parsed = persistedSchema.safeParse(
      JSON.parse(localStorage.getItem(storageKey) ?? "null"),
    );
    if (parsed.success) {
      const saved = parsed.data;
      const course = Object.hasOwn(catalog.names, saved.course)
        ? saved.course
        : data.course;
      const years = yearsFor(catalog, course);
      const year = years.includes(saved.year) ? saved.year : (years[0] ?? 0);
      const sameContext = course === saved.course && year === saved.year;
      const selected = sameContext
        ? [...new Set(saved.selected)].filter((code) =>
            catalog.list.some((s) => s.code === code),
          )
        : defaultSelection(catalog, course, year);
      data = {
        ...saved,
        course,
        year,
        selected,
        customOrder: sameContext && saved.customOrder,
      };
    }
  } catch {
    // Storage may be unavailable or malformed.
  }
  return {
    data,
    epoch: 0,
    persist: false,
    completed: {},
    pendingMeans: {},
    meanErrors: {},
  };
}
export const emptySubjectData = { grades: {}, revision: 0 };
function reducer(state: State, action: Action, catalog: Catalog): State {
  const { data } = state;
  switch (action.type) {
    case "reset":
      return {
        data: initialData(catalog),
        epoch: state.epoch + 1,
        persist: false,
        completed: {},
        pendingMeans: {},
        meanErrors: {},
      };
    case "context":
      return {
        ...state,
        persist: true,
        data: {
          ...data,
          course: action.course,
          year: action.year,
          selected: defaultSelection(catalog, action.course, action.year),
          customOrder: false,
        },
      };
    case "add":
      return {
        ...state,
        persist: true,
        data: {
          ...data,
          selected: [...new Set([...data.selected, ...action.codes])],
        },
      };
    case "remove":
      return {
        ...state,
        persist: true,
        data: {
          ...data,
          selected: data.selected.filter((code) => code !== action.code),
        },
      };
    case "reorder":
      return {
        ...state,
        persist: true,
        data: { ...data, selected: action.codes, customOrder: true },
      };
    case "grades": {
      const subjectData = data.subjects[action.code] ?? emptySubjectData;
      return {
        ...state,
        persist: true,
        pendingMeans: { ...state.pendingMeans, [action.code]: action.pending },
        meanErrors: { ...state.meanErrors, [action.code]: undefined },
        data: {
          ...data,
          subjects: {
            ...data.subjects,
            [action.code]: {
              ...subjectData,
              grades: { ...subjectData.grades, ...action.grades },
              revision: subjectData.revision + 1,
            },
          },
        },
      };
    }
    case "meanStarted":
      return {
        ...state,
        pendingMeans: { ...state.pendingMeans, [action.code]: true },
        meanErrors: { ...state.meanErrors, [action.code]: undefined },
      };
    case "mean": {
      const subjectData = data.subjects[action.code] ?? emptySubjectData;
      if (
        action.epoch !== state.epoch ||
        action.revision !== subjectData.revision ||
        action.request <= (state.completed[action.code] ?? 0)
      )
        return state;
      if ("error" in action.result) {
        return {
          ...state,
          completed: { ...state.completed, [action.code]: action.request },
          pendingMeans: { ...state.pendingMeans, [action.code]: false },
          meanErrors: {
            ...state.meanErrors,
            [action.code]: action.result.error,
          },
        };
      }
      return {
        ...state,
        persist: true,
        completed: { ...state.completed, [action.code]: action.request },
        pendingMeans: { ...state.pendingMeans, [action.code]: false },
        meanErrors: { ...state.meanErrors, [action.code]: undefined },
        data: {
          ...data,
          subjects: {
            ...data.subjects,
            [action.code]: {
              ...subjectData,
              mean: { value: action.result.value, revision: action.revision },
            },
          },
        },
      };
    }
  }
}

const StateContext = createContext<{
  state: State;
  dispatch: Dispatch<Action>;
  updateGrade: (subject: Subject, name: string, value: string) => void;
  updateGrades: (subject: Subject, grades: Grades) => void;
  calculateMean: (subject: Subject) => Promise<Calculation>;
} | null>(null);
export function StateProvider({
  catalog,
  children,
}: {
  catalog: Catalog;
  children: ReactNode;
}) {
  const [state, dispatch] = useReducer(
    (state: State, action: Action) => reducer(state, action, catalog),
    catalog,
    restore,
  );
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const requests = useRef(
    new Map<
      string,
      { epoch: number; revision: number; promise: Promise<Calculation> }
    >(),
  );
  const sequence = useRef(0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: Cancel pending calculations when data is reset.
  useLayoutEffect(() => {
    const pending = timers.current;
    const active = requests.current;
    return () => {
      for (const timer of pending.values()) clearTimeout(timer);
      pending.clear();
      active.clear();
    };
  }, [state.epoch]);

  function clearScheduledMean(code: string) {
    clearTimeout(timers.current.get(code));
    timers.current.delete(code);
  }

  function requestMean(subject: Subject, grades: Grades, revision: number) {
    clearScheduledMean(subject.code);
    const epoch = state.epoch;
    const existing = requests.current.get(subject.code);
    if (existing?.epoch === epoch && existing.revision === revision)
      return existing.promise;
    dispatch({ type: "meanStarted", code: subject.code });
    const request = ++sequence.current;
    const promise = calculate(subject, grades)
      .then((answer) => {
        if ("media" in answer) {
          dispatch({
            type: "mean",
            code: subject.code,
            epoch,
            revision,
            request,
            result: { value: answer.media },
          });
        }
        return answer;
      })
      .catch((error: unknown) => {
        dispatch({
          type: "mean",
          code: subject.code,
          epoch,
          revision,
          request,
          result: {
            error:
              error instanceof Error
                ? error.message
                : "Falha ao calcular notas.",
          },
        });
        throw error;
      })
      .finally(() => {
        if (requests.current.get(subject.code)?.promise === promise)
          requests.current.delete(subject.code);
      });
    requests.current.set(subject.code, { epoch, revision, promise });
    return promise;
  }

  function updateGrades(subject: Subject, updates: Grades) {
    const previous = state.data.subjects[subject.code] ?? emptySubjectData;
    const grades = { ...previous.grades, ...updates };
    const revision = previous.revision + 1;
    clearScheduledMean(subject.code);
    const assessments = [...subject.exams, ...subject.assignments];
    const filled = assessments.filter((assessment) =>
      hasGrade(grades, assessment.name),
    );
    const pending =
      filled.length > 0 &&
      !filled.some(
        ({ name }) =>
          !Number.isFinite(Number(grades[name])) ||
          Number(grades[name]) < 0 ||
          Number(grades[name]) > 10,
      );
    dispatch({ type: "grades", code: subject.code, grades: updates, pending });
    if (!pending) return;
    timers.current.set(
      subject.code,
      setTimeout(() => {
        void requestMean(subject, grades, revision).catch(() => {
          /* Error is stored by requestMean. */
        });
      }, 600),
    );
  }

  function updateGrade(subject: Subject, name: string, value: string) {
    updateGrades(subject, { [name]: value });
  }

  function calculateMean(subject: Subject) {
    const { grades, revision } =
      state.data.subjects[subject.code] ?? emptySubjectData;
    return requestMean(subject, grades, revision);
  }
  useLayoutEffect(() => {
    try {
      if (state.persist)
        localStorage.setItem(storageKey, JSON.stringify(state.data));
      else if (state.epoch > 0) localStorage.removeItem(storageKey);
    } catch {
      // Keep the application usable if storage is disabled.
    }
  }, [state]);
  return (
    <StateContext.Provider
      value={{ state, dispatch, updateGrade, updateGrades, calculateMean }}
    >
      {children}
    </StateContext.Provider>
  );
}

export function useDashboard() {
  const value = useContext(StateContext);
  if (!value) throw Error("StateProvider ausente.");
  return value;
}
