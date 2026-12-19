import {
  createContext,
  useContext,
  useLayoutEffect,
  useReducer,
  type Dispatch,
  type ReactNode,
} from "react";
import { z } from "zod";
import type { Catalog } from "./grades.ts";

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
};
type Action =
  | { type: "context"; course: string; year: number }
  | { type: "add"; codes: string[] }
  | { type: "remove"; code: string }
  | { type: "reorder"; codes: string[] }
  | { type: "grade"; code: string; name: string; value: string }
  | {
      type: "mean";
      code: string;
      value: number;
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
  return { data, epoch: 0, persist: false, completed: {} };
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
    case "grade": {
      const subjectData = data.subjects[action.code] ?? emptySubjectData;
      return {
        ...state,
        persist: true,
        data: {
          ...data,
          subjects: {
            ...data.subjects,
            [action.code]: {
              ...subjectData,
              grades: { ...subjectData.grades, [action.name]: action.value },
              revision: subjectData.revision + 1,
            },
          },
        },
      };
    }
    case "mean": {
      if (
        action.epoch !== state.epoch ||
        action.request <= (state.completed[action.code] ?? 0)
      )
        return state;
      const subjectData = data.subjects[action.code] ?? emptySubjectData;
      return {
        ...state,
        persist: true,
        completed: { ...state.completed, [action.code]: action.request },
        data: {
          ...data,
          subjects: {
            ...data.subjects,
            [action.code]: {
              ...subjectData,
              mean: { value: action.value, revision: action.revision },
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
    <StateContext.Provider value={{ state, dispatch }}>
      {children}
    </StateContext.Provider>
  );
}

export function useDashboard() {
  const value = useContext(StateContext);
  if (!value) throw Error("StateProvider ausente.");
  return value;
}
