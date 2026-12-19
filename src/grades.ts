import { z } from "zod";

const numericWeight = z.union([
  z.number(),
  z.string().trim().min(1).transform(Number).pipe(z.number()),
]);
const fraction = (value: number) => (value > 1 ? value / 100 : value);
const slotSchema = z.object({ name: z.string(), weight: numericWeight });
const subjectSchema = z
  .object({
    code: z.string(),
    name: z.string(),
    courses: z
      .record(z.string(), z.number())
      .nullish()
      .transform((value) => value ?? {}),
    exams: z
      .array(slotSchema)
      .nullish()
      .transform((value) => value ?? []),
    assignments: z
      .array(slotSchema)
      .nullish()
      .transform((value) => value ?? []),
    examWeight: numericWeight.nullish(),
    exam_weight: numericWeight.nullish(),
    assignmentWeight: numericWeight.nullish(),
    assignment_weight: numericWeight.nullish(),
  })
  .refine(
    (s) =>
      (s.examWeight ?? s.exam_weight) !== undefined &&
      (s.assignmentWeight ?? s.assignment_weight) !== undefined,
  )
  .transform(
    ({
      examWeight,
      exam_weight,
      assignmentWeight,
      assignment_weight,
      ...subject
    }) => ({
      ...subject,
      examWeight: fraction(examWeight ?? exam_weight ?? 0),
      assignmentWeight: fraction(assignmentWeight ?? assignment_weight ?? 0),
    }),
  );

export type Subject = z.infer<typeof subjectSchema>;
export type Slot = z.infer<typeof slotSchema>;
export type Grades = Record<string, string>;

export function hasGrade(values: Grades, name: string) {
  return (values[name] ?? "") !== "";
}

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
  const entries = Array.isArray(subjects)
    ? z.array(subjectSchema).parse(subjects)
    : Object.entries(
        z.record(z.string(), z.object({}).passthrough()).parse(subjects),
      ).map(([code, subject]) => subjectSchema.parse({ ...subject, code }));
  const byCode = new Map<string, Subject>();
  for (const subject of entries) {
    const previous = byCode.get(subject.code);
    byCode.set(
      subject.code,
      previous
        ? {
            ...previous,
            courses: { ...previous.courses, ...subject.courses },
          }
        : subject,
    );
  }
  return { names, list: [...byCode.values()] };
}

export type Catalog = ReturnType<typeof catalog>;

export function payload(
  subject: Subject,
  values: Grades,
  target?: string | number | null,
) {
  function group(slots: Slot[]) {
    const known: { peso: number; valor: number }[] = [];
    const gaps: { peso: number }[] = [];
    for (const { name, weight } of slots) {
      const value = values[name] ?? "";
      if (target != null && !hasGrade(values, name))
        gaps.push({ peso: weight });
      else known.push({ peso: weight, valor: Number(value) });
    }
    return { known, gaps };
  }
  const exams = group(subject.exams);
  const assignments = group(subject.assignments);
  return {
    peso_prova: subject.examWeight,
    peso_trabalho: subject.assignmentWeight,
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
