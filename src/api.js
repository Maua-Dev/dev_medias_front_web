import { catalog, payload } from "./grades.js";

const cdn = "https://d3c1aqxshha6rg.cloudfront.net/";
const api =
  "https://guoe42mjjk.execute-api.us-east-1.amazonaws.com/prod/mss-medias/";
const final = api + "calculate-mean";
const goal = api + "grade-optmizer";

// Backend exige float mesmo para notas e pesos inteiros.
export const serialize = (data) =>
  JSON.stringify(data).replace(/:(\d+)(?=[,}])/g, ":$1.0");

async function request(url, data) {
  if (!url) throw Error("URL da API ausente.");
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
  const result = await response.json();
  if (result.erro || (result.message && !result.notas && result.media == null))
    throw Error(result.erro || result.message);
  return result;
}

export async function load() {
  return catalog(
    ...(await Promise.all([
      request(cdn + "courses.json"),
      request(cdn + "allSubjects.json"),
    ])),
  );
}

export async function calculate(subject, values, target) {
  const data = payload(subject, values, target);
  const result = await request(target == null ? final : goal, data);
  if (target == null && Number.isFinite(result.media))
    return { media: result.media };
  if (target != null && result.notas) {
    const gaps = [...subject.exams, ...subject.assignments].filter(
      (g) => !values[g.name],
    );
    const scores = [...result.notas.provas, ...result.notas.trabalhos];
    if (
      scores.length === gaps.length &&
      scores.every((s) => Number.isFinite(s.valor))
    )
      return {
        suggestions: gaps.map((g, i) => [g.name, scores[i].valor]),
        status: result.status,
      };
  }
  throw Error("Resposta inválida do serviço de notas.");
}
