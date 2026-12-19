import test from "node:test";
import assert from "node:assert/strict";
import { catalog, payload } from "./grades.ts";
import { serialize } from "./api.ts";

test("API recebe inteiros como float sem alterar frações", () => {
  assert.equal(
    serialize({ provas: [{ valor: 7, peso: 0.5 }], peso_trabalho: 0 }),
    '{"provas":[{"valor":7.0,"peso":0.5}],"peso_trabalho":0.0}',
  );
});

const subject = {
  name: "Matemática",
  exams: [
    { name: "P1", weight: 1 },
    { name: "P2", weight: 2 },
  ],
  exam_weight: 60,
  assignment_weight: 0.4,
  courses: { CIC: 2 },
};
const { names, list } = catalog([{ código: "CIC", nome: "Computação" }], {
  MAT: subject,
});

test("catálogo aceita formatos do Flutter", () => {
  assert.equal(names.CIC, "Computação");
  assert.deepEqual(catalog(names, [{ code: "MAT", ...subject }]).list, list);
});
test("média inclui zeros e normaliza pesos", () => {
  assert.deepEqual(payload(list[0], { P1: "7.5" }), {
    peso_prova: 0.6,
    peso_trabalho: 0.4,
    provas_que_tenho: [
      { peso: 1, valor: 7.5 },
      { peso: 2, valor: 0 },
    ],
    trabalhos_que_tenho: [],
  });
});
test("meta distingue zero de campo vazio", () => {
  const body = payload(list[0], { P1: "0" }, 6);
  assert.deepEqual(body.provas_que_quero, [{ peso: 2 }]);
  assert.deepEqual(body.provas_que_tenho, [{ peso: 1, valor: 0 }]);
  assert.equal(body.media_desejada, 6);
});

test("catálogo normaliza pesos numéricos e avaliações nulas", () => {
  const { list } = catalog(names, {
    MAT: {
      name: "Matemática",
      examWeight: "60",
      assignmentWeight: null,
      assignment_weight: "0.4",
      exams: null,
      assignments: null,
      courses: null,
    },
  });
  assert.deepEqual(payload(list[0], {}), {
    peso_prova: 0.6,
    peso_trabalho: 0.4,
    provas_que_tenho: [],
    trabalhos_que_tenho: [],
  });
});

test("catálogo une vínculos de matérias com código repetido", () => {
  const { list } = catalog(names, [
    { code: "MAT", ...subject },
    { code: "MAT", ...subject, courses: { ADM: 1 } },
  ]);
  assert.equal(list.length, 1);
  assert.deepEqual(list[0].courses, { CIC: 2, ADM: 1 });
});

test("catálogo rejeita pesos inválidos", () => {
  assert.throws(() =>
    catalog(names, { MAT: { ...subject, exam_weight: "inválido" } }),
  );
});
