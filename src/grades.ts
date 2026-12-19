import { z } from "zod";

const slotSchema = z.object({ name: z.string(), weight: z.number() });
const subjectSchema = z
  .object({
    code: z.string(),
    name: z.string(),
    courses: z.record(z.string(), z.number()).default({}),
    exams: z.array(slotSchema).default([]),
    assignments: z.array(slotSchema).default([]),
    examWeight: z.number().optional(),
    exam_weight: z.number().optional(),
    assignmentWeight: z.number().optional(),
    assignment_weight: z.number().optional(),
  })
  .refine(
    (s) =>
      (s.examWeight ?? s.exam_weight) !== undefined &&
      (s.assignmentWeight ?? s.assignment_weight) !== undefined,
  );

export type Subject = z.infer<typeof subjectSchema>;
export type Slot = z.infer<typeof slotSchema>;
export type Grades = Record<string, string>;

const courseSchema = z.object({
  código: z.string().optional(),
  codigo: z.string().optional(),
  code: z.string().optional(),
  nome: z.string().optional(),
  name: z.string().optional(),
});

export function catalog(courses: unknown, subjects: unknown) {
  const names = Array.isArray(courses)
    ? Object.fromEntries(
        z
          .array(courseSchema)
          .parse(courses)
          .map((c) => [
            z.string().parse(c.código ?? c.codigo ?? c.code),
            z.string().parse(c.nome ?? c.name),
          ]),
      )
    : z.record(z.string(), z.string()).parse(courses);
  const list = Array.isArray(subjects)
    ? z.array(subjectSchema).parse(subjects)
    : Object.entries(
        z.record(z.string(), z.object({}).passthrough()).parse(subjects),
      ).map(([code, subject]) => subjectSchema.parse({ ...subject, code }));
  return { names, list };
}

export type Catalog = ReturnType<typeof catalog>;

export function payload(
  subject: Subject,
  values: Grades,
  target?: string | number | null,
) {
  const fraction = (n: number) => (n > 1 ? n / 100 : n);
  function group(slots: Slot[]) {
    const known: { peso: number; valor: number }[] = [];
    const gaps: { peso: number }[] = [];
    for (const { name, weight } of slots) {
      const value = values[name] ?? "";
      if (target != null && value === "") gaps.push({ peso: weight });
      else known.push({ peso: weight, valor: Number(value) });
    }
    return { known, gaps };
  }
  const exams = group(subject.exams);
  const assignments = group(subject.assignments);
  return {
    peso_prova: fraction(subject.examWeight ?? subject.exam_weight ?? 0),
    peso_trabalho: fraction(
      subject.assignmentWeight ?? subject.assignment_weight ?? 0,
    ),
    provas_que_tenho: exams.known,
    trabalhos_que_tenho: assignments.known,
    ...(target != null
      ? {
          media_desejada: Number(target),
          provas_que_quero: exams.gaps,
          trabalhos_que_quero: assignments.gaps,
        }
      : {}),
  };
}
