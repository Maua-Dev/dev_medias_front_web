export function catalog(courses, subjects) {
  const names = Array.isArray(courses)
    ? Object.fromEntries(
        courses.map((c) => [c.código ?? c.codigo ?? c.code, c.nome ?? c.name]),
      )
    : courses;
  const list = Object.entries(subjects).map(([code, s]) => ({
    code,
    ...s,
    exams: s.exams ?? [],
    assignments: s.assignments ?? [],
  }));
  return { names, list };
}

export function payload(subject, values, target) {
  const fraction = (n) => (n > 1 ? n / 100 : Number(n));
  const body = {
    peso_prova: fraction(subject.examWeight ?? subject.exam_weight),
    peso_trabalho: fraction(
      subject.assignmentWeight ?? subject.assignment_weight,
    ),
  };
  if (target != null) body.media_desejada = Number(target);
  function group(key, slots) {
    const known = (body[key + "_que_tenho"] = []);
    const gaps = [];
    for (const { name, weight } of slots) {
      const value = values[name] ?? "";
      if (target != null && value === "") gaps.push({ peso: weight });
      else known.push({ peso: weight, valor: Number(value) });
    }
    if (target != null) body[key + "_que_quero"] = gaps;
  }
  group("provas", subject.exams);
  group("trabalhos", subject.assignments);
  return body;
}
