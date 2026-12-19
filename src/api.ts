import { z } from "zod";
import {
  catalog,
  hasGrade,
  payload,
  type Grades,
  type Subject,
} from "./grades.ts";

const normalizeBase = (url: string) => `${url.replace(/\/+$/, "")}/`;

export const serialize = (data: unknown) =>
  JSON.stringify(data).replace(/:(\d+)(?=[,}])/g, ":$1.0");

const errorSchema = z.object({
  erro: z.string().optional(),
  message: z.string().optional(),
  notas: z.unknown().optional(),
  media: z.unknown().optional(),
});
async function request(
  url: string,
  data?: ReturnType<typeof payload>,
): Promise<unknown> {
  const response = await fetch(
    url,
    data
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: serialize(data),
        }
      : {},
  );
  if (response.status === 404 && data?.media_desejada != null)
    throw Error("Meta inatingível com essas notas.");
  if (!response.ok) throw Error("Serviço indisponível. Tente novamente.");
  const result: unknown = await response.json();
  const parsed = errorSchema.safeParse(result);
  if (parsed.success) {
    const { erro, message, notas, media } = parsed.data;
    if (erro || (message && !notas && media == null))
      throw Error(erro || message);
  }
  return result;
}

export async function load() {
  const cdn = normalizeBase(import.meta.env.VITE_CATALOG_URL);
  const [courses, subjects] = await Promise.all([
    request(`${cdn}courses.json`),
    request(`${cdn}allSubjects.json`),
  ]);
  return catalog(courses, subjects);
}

const scoreSchema = z.array(z.object({ valor: z.number() }));
const targetSchema = z.object({
  notas: z.object({ provas: scoreSchema, trabalhos: scoreSchema }),
  status: z.union([z.string(), z.number()]).nullish(),
});
export type Calculation =
  | { media: number }
  | { suggestions: [string, number][]; status?: string | number | null };

export async function calculate(
  subject: Subject,
  values: Grades,
  target?: string | number | null,
): Promise<Calculation> {
  const api = normalizeBase(import.meta.env.VITE_API_URL);
  const data = payload(subject, values, target);
  const result = await request(
    api + (target == null ? "calculate-mean" : "grade-optmizer"),
    data,
  );
  if (target == null) {
    const mean = z.object({ media: z.number() }).safeParse(result);
    if (mean.success) return mean.data;
  } else {
    const parsed = targetSchema.safeParse(result);
    if (parsed.success) {
      const examGaps = subject.exams.filter((g) => !hasGrade(values, g.name));
      const assignmentGaps = subject.assignments.filter(
        (g) => !hasGrade(values, g.name),
      );
      const { notas, status } = parsed.data;
      if (
        notas.provas.length === examGaps.length &&
        notas.trabalhos.length === assignmentGaps.length
      ) {
        const gaps = [...examGaps, ...assignmentGaps];
        const scores = [...notas.provas, ...notas.trabalhos];
        return {
          suggestions: gaps.map((g, i) => [g.name, scores[i].valor]),
          status,
        };
      }
    }
  }
  throw Error("Resposta inválida do serviço de notas.");
}
