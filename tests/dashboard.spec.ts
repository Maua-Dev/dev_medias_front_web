import { expect, test } from "@playwright/test";

const catalogCoursesUrl = "https://catalog.example.test/data/courses.json";
const catalogSubjectsUrl = "https://catalog.example.test/data/allSubjects.json";
const meanUrl = "https://api.example.test/v1/calculate-mean";
const optimizerUrl = "https://api.example.test/v1/grade-optmizer";

const courses = { CIC: "Computação", ADM: "Administração" };
const subject = (name: string, courses: Record<string, number>) => ({
  name,
  courses,
  examWeight: 100,
  assignmentWeight: 0,
  exams: [{ name: "P1", weight: 1 }],
  assignments: [],
});
const subjects = {
  MAT: subject("Matemática", { CIC: 1, ADM: 2 }),
  PRO: subject("Programação", { CIC: 1 }),
  ALG: subject("Álgebra", { CIC: 2 }),
  ECO: subject("Economia", { ADM: 1 }),
};

test.beforeEach(async ({ page }) => {
  await page.route(catalogCoursesUrl, (route) =>
    route.fulfill({ json: courses }),
  );
  await page.route(catalogSubjectsUrl, (route) =>
    route.fulfill({ json: subjects }),
  );
  await page.goto("/");
});

test("exibe skeletons enquanto catálogo está carregando", async ({ page }) => {
  let finish: (() => void) | undefined;
  await page.route(catalogSubjectsUrl, async (route) => {
    await new Promise<void>((resolve) => {
      finish = resolve;
    });
    await route.fulfill({ json: subjects });
  });
  await page.reload();
  const loading = page
    .getByRole("status")
    .filter({ hasText: "Carregando matérias…" });
  await expect(loading).toBeVisible();
  await expect(loading.locator(".skeleton").first()).toBeVisible();
  await expect.poll(() => Boolean(finish)).toBe(true);
  finish?.();
  await expect(loading).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: /MAT Matemática/ }),
  ).toBeVisible();
});

test("mantém cores claras da calculadora mesmo com tema escuro do sistema", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "dark" });
  const course = page.getByLabel("Curso");
  const background = await course.evaluate(
    (element) => getComputedStyle(element).backgroundColor,
  );
  const border = await course.evaluate(
    (element) => getComputedStyle(element).borderTopColor,
  );
  await page.getByRole("button", { name: /MAT Matemática/ }).click();
  const grade = page.getByRole("spinbutton", { name: "P1" });
  await expect(grade).toHaveCSS("background-color", background);
  await expect(grade).toHaveCSS("border-top-color", border);
  await expect(page.getByRole("tab", { name: "Minha média" })).toHaveCSS(
    "background-color",
    background,
  );
  await page.getByRole("tab", { name: "Quanto preciso?" }).click();
  await expect(
    page.getByRole("spinbutton", { name: "Média desejada" }),
  ).toHaveCSS("background-color", background);
  await expect(page.getByRole("tab", { name: "Quanto preciso?" })).toHaveCSS(
    "background-color",
    background,
  );
});

test("personaliza matérias e restaura seleção ao reabrir", async ({ page }) => {
  await expect(
    page.getByRole("button", { name: /MAT Matemática/ }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Remover PRO" }).click();
  await page.getByRole("button", { name: "Adicionar matérias" }).click();
  await expect(page.getByRole("checkbox", { name: /Matemática/ })).toHaveCount(
    0,
  );
  await page.getByRole("textbox", { name: "Buscar matérias" }).fill("ALG");
  await page.getByRole("checkbox", { name: /Álgebra/ }).check();
  await page.getByRole("textbox", { name: "Buscar matérias" }).fill("Economia");
  await page.getByRole("checkbox", { name: /Economia/ }).check();
  await page.getByRole("button", { name: "Adicionar 2 matérias" }).click();
  await page.reload();
  await expect(page.getByRole("button", { name: /ALG Álgebra/ })).toBeVisible();
  await expect(
    page.getByRole("button", { name: /ECO Economia/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /PRO Programação/ }),
  ).toHaveCount(0);
  await page.getByLabel("Ano").selectOption("2");
  await page.getByLabel("Ano").selectOption("1");
  await expect(
    page.getByRole("button", { name: /PRO Programação/ }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: /ECO Economia/ })).toHaveCount(
    0,
  );
});

test("restaura contexto, recarrega padrão e compartilha nota zero entre cursos", async ({
  page,
}) => {
  await page.route(meanUrl, (route) => {
    expect(route.request().postData()).toContain('"valor":0.0');
    return route.fulfill({ json: { media: 0 } });
  });
  await page.getByRole("button", { name: /MAT Matemática/ }).click();
  await page.getByRole("spinbutton", { name: "P1" }).fill("0");
  await page.getByRole("button", { name: "Fechar" }).click();
  await page.reload();
  await page.getByRole("button", { name: /MAT Matemática/ }).click();
  await expect(page.getByRole("spinbutton", { name: "P1" })).toHaveValue("0");
  await page.getByRole("button", { name: "Calcular média" }).click();
  await expect(page.getByRole("dialog").getByRole("status")).toContainText(
    "0,00",
  );
  await page.getByRole("button", { name: "Fechar" }).click();
  await page.getByLabel("Curso").selectOption("ADM");
  await page.getByLabel("Ano").selectOption("2");
  await page.reload();
  await expect(page.getByLabel("Curso")).toHaveValue("ADM");
  await expect(page.getByLabel("Ano")).toHaveValue("2");
  await expect(
    page.getByRole("button", { name: /MAT Matemática/ }),
  ).toContainText("0,00");
  await page.getByRole("button", { name: /MAT Matemática/ }).click();
  await expect(page.getByRole("spinbutton", { name: "P1" })).toHaveValue("0");
  await page.getByRole("button", { name: "Fechar" }).click();
  await page.getByLabel("Curso").selectOption("CIC");
  await expect(
    page.getByRole("button", { name: /PRO Programação/ }),
  ).toBeVisible();
});

test("calcula, marca média desatualizada, preserva em erro e reinclusão", async ({
  page,
}) => {
  let response: object = { media: 7.5 };
  await page.route(meanUrl, async (route) => {
    expect(route.request().postData()).toContain('"valor":7.5');
    await route.fulfill({ json: response });
  });
  await page.getByRole("button", { name: /MAT Matemática/ }).click();
  await page.getByRole("spinbutton", { name: "P1" }).fill("7.5");
  await page.getByRole("button", { name: "Calcular média" }).click();
  await expect(page.getByRole("dialog").getByRole("status")).toContainText(
    "7,50",
  );
  await page.getByRole("button", { name: "Fechar" }).click();
  await expect(
    page.getByRole("button", { name: /MAT Matemática/ }),
  ).toContainText("7,50");
  await page.unroute(meanUrl);
  await page.route(meanUrl, (route) => route.fulfill({ status: 500 }));
  await page.getByRole("button", { name: /MAT Matemática/ }).click();
  await page.getByRole("spinbutton", { name: "P1" }).fill("8");
  await expect(page.getByRole("dialog").getByRole("status")).toContainText(
    "Serviço indisponível",
  );
  await page.getByRole("button", { name: "Fechar" }).click();
  await page.reload();
  await expect(
    page.getByRole("button", { name: /MAT Matemática/ }),
  ).toContainText("Desatualizada");
  await page.unroute(meanUrl);
  response = { media: "8" };
  await page.route(meanUrl, (route) => route.fulfill({ json: response }));
  await page.getByRole("button", { name: /MAT Matemática/ }).click();
  await page.getByRole("button", { name: "Calcular média" }).click();
  await expect(page.getByRole("dialog").getByRole("status")).toContainText(
    "Resposta inválida",
  );
  await page.unroute(meanUrl);
  await page.route(meanUrl, (route) => route.fulfill({ status: 500 }));
  await page.getByRole("button", { name: "Calcular média" }).click();
  await expect(page.getByRole("dialog").getByRole("status")).toContainText(
    "Serviço indisponível",
  );
  await page.getByRole("button", { name: "Fechar" }).click();
  await page.getByRole("button", { name: "Remover MAT" }).click();
  await page.getByRole("button", { name: "Adicionar matérias" }).click();
  await page.getByRole("checkbox", { name: /Matemática/ }).check();
  await page.getByRole("button", { name: "Adicionar 1 matéria" }).click();
  await expect(
    page.getByRole("button", { name: /MAT Matemática/ }),
  ).toContainText("7,50");
  await page.getByRole("button", { name: /MAT Matemática/ }).click();
  await expect(page.getByRole("spinbutton", { name: "P1" })).toHaveValue("8");
  await page.unroute(meanUrl);
  await page.route(meanUrl, (route) => route.fulfill({ json: { media: 8 } }));
  await page.getByRole("button", { name: "Calcular média" }).click();
  await expect(page.getByRole("dialog").getByRole("status")).toContainText(
    "8,00",
  );
  await page.getByRole("button", { name: "Fechar" }).click();
  await page.reload();
  await expect(
    page.getByRole("button", { name: /MAT Matemática/ }),
  ).toContainText("8,00");
  await expect(
    page.getByRole("button", { name: /MAT Matemática/ }),
  ).not.toContainText("Desatualizada");
});

test("associa respostas atrasadas à matéria e ignora resposta após redefinição", async ({
  page,
}) => {
  let complete: (() => void) | undefined;
  let received = false;
  await page.route(meanUrl, async (route) => {
    received = true;
    await new Promise<void>((resolve) => {
      complete = resolve;
    });
    await route.fulfill({ json: { media: 9 } });
  });
  await page.getByRole("button", { name: /MAT Matemática/ }).click();
  await page.getByRole("spinbutton", { name: "P1" }).fill("9");
  await page.getByRole("button", { name: "Calcular média" }).click();
  await expect.poll(() => received).toBe(true);
  await page.getByRole("button", { name: "Fechar" }).click();
  await page.getByRole("button", { name: /PRO Programação/ }).click();
  complete?.();
  await page.getByRole("button", { name: "Fechar" }).click();
  await expect(
    page.getByRole("button", { name: /MAT Matemática/ }),
  ).toContainText("9,00");
  await expect(
    page.getByRole("button", { name: /PRO Programação/ }),
  ).toContainText("—");

  await page.getByLabel("Curso").selectOption("ADM");
  await page.getByLabel("Ano").selectOption("2");
  await page.getByRole("button", { name: "Adicionar matérias" }).click();
  await page.getByRole("checkbox", { name: /Economia/ }).check();
  await page.getByRole("button", { name: "Adicionar 1 matéria" }).click();
  received = false;
  await page.getByRole("button", { name: /MAT Matemática/ }).click();
  await page.getByRole("button", { name: "Calcular média" }).click();
  await expect.poll(() => received).toBe(true);
  await page.getByRole("button", { name: "Fechar" }).click();
  await page.getByRole("button", { name: "Redefinir dados" }).click();
  await page.getByRole("button", { name: "Cancelar" }).click();
  await expect(
    page.getByRole("button", { name: /MAT Matemática/ }),
  ).toContainText("9,00");
  await page.getByRole("button", { name: "Redefinir dados" }).click();
  await page.getByRole("button", { name: "Redefinir", exact: true }).click();
  const response = page.waitForResponse(meanUrl);
  complete?.();
  await response;
  await expect(
    page.getByRole("button", { name: /MAT Matemática/ }),
  ).toContainText("—");
  await page.reload();
  await expect(page.getByLabel("Curso")).toHaveValue("CIC");
  await expect(page.getByLabel("Ano")).toHaveValue("1");
  await expect(
    page.getByRole("button", { name: /PRO Programação/ }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: /ECO Economia/ })).toHaveCount(
    0,
  );
  await page.getByRole("button", { name: /MAT Matemática/ }).click();
  await expect(page.getByRole("spinbutton", { name: "P1" })).toHaveValue("");
});

test("calcula notas necessárias e mantém cards utilizáveis no celular", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.route(optimizerUrl, async (route) => {
    expect(route.request().postData()).toContain('"media_desejada":6.0');
    await route.fulfill({
      json: { notas: { provas: [{ valor: 6 }], trabalhos: [] } },
    });
  });
  await expect(
    page.getByRole("button", { name: /MAT Matemática/ }),
  ).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    375,
  );
  await page.getByRole("button", { name: /MAT Matemática/ }).click();
  await page.setViewportSize({ width: 320, height: 480 });
  await page.getByRole("tab", { name: "Quanto preciso?" }).click();
  await page.getByRole("button", { name: "Calcular notas" }).click();
  await expect(page.getByRole("spinbutton", { name: "P1" })).toHaveAttribute(
    "placeholder",
    "6,00",
  );
  await expect(page.getByRole("spinbutton", { name: "P1" })).toHaveValue("");
  await expect(
    page.getByRole("button", { name: "Preencher notas sugeridas" }),
  ).toBeInViewport();
  await expect(page.getByRole("button", { name: "Fechar" })).toBeInViewport();
  await page.getByRole("button", { name: "Fechar" }).click();
  await expect(
    page.getByRole("button", { name: /MAT Matemática/ }),
  ).toContainText("—");
});

test("aplica notas sugeridas com precisão, preserva zero e recalcula média", async ({
  page,
}) => {
  await page.route(catalogSubjectsUrl, (route) =>
    route.fulfill({
      json: {
        ...subjects,
        MAT: {
          ...subjects.MAT,
          exams: ["P1", "P2", "P3"].map((name) => ({ name, weight: 1 })),
        },
      },
    }),
  );
  await page.route(optimizerUrl, (route) =>
    route.fulfill({
      json: {
        notas: {
          provas: [{ valor: 8.12345 }, { valor: 9.87655 }],
          trabalhos: [],
        },
      },
    }),
  );
  const requests: number[][] = [];
  await page.route(meanUrl, (route) => {
    const values: number[] = route
      .request()
      .postDataJSON()
      .provas_que_tenho.map(({ valor }: { valor: number }) => valor);
    requests.push(values);
    return route.fulfill({
      json: { media: values.reduce((sum, value) => sum + value, 0) / 3 },
    });
  });
  await page.reload();
  const card = page.getByRole("button", { name: /MAT Matemática/ });
  await card.click();
  await page.getByRole("spinbutton", { name: "P1" }).fill("0");
  await expect(page.getByRole("dialog").getByRole("status")).toContainText(
    "0,00",
  );
  requests.length = 0;
  await page.getByRole("tab", { name: "Quanto preciso?" }).click();
  await page.getByRole("button", { name: "Calcular notas" }).click();
  await expect(page.getByRole("spinbutton", { name: "P2" })).toHaveAttribute(
    "placeholder",
    "8,12",
  );
  await expect(page.getByRole("spinbutton", { name: "P2" })).toHaveValue("");
  await expect(page.getByRole("spinbutton", { name: "P1" })).toHaveValue("0");
  await page.getByRole("button", { name: "Preencher notas sugeridas" }).click();
  await expect(page.getByRole("tab", { name: "Minha média" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(page.getByRole("spinbutton", { name: "P1" })).toHaveValue("0");
  await expect(page.getByRole("spinbutton", { name: "P2" })).toHaveValue(
    "8.12345",
  );
  await expect(page.getByRole("spinbutton", { name: "P3" })).toHaveValue(
    "9.87655",
  );
  await expect.poll(() => requests).toEqual([[0, 8.12345, 9.87655]]);
  await expect(page.getByRole("dialog").getByRole("status")).toContainText(
    "6,00",
  );
  await page.reload();
  await card.click();
  await expect(page.getByRole("spinbutton", { name: "P2" })).toHaveValue(
    "8.12345",
  );
  await expect(page.getByRole("spinbutton", { name: "P3" })).toHaveValue(
    "9.87655",
  );
  await page.getByRole("spinbutton", { name: "P2" }).fill("5.12345");
  await expect(page.getByRole("dialog").getByRole("status")).toContainText(
    "5,00",
  );
});

test("exibe muitas notas sugeridas nos campos vazios sem duplicar a lista", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.route(catalogSubjectsUrl, (route) =>
    route.fulfill({
      json: {
        ...subjects,
        MAT: {
          ...subjects.MAT,
          exams: ["P1", "P2", "P3", "P4", "P5", "P6"].map((name) => ({
            name,
            weight: 1,
          })),
        },
      },
    }),
  );
  await page.route(meanUrl, (route) => route.fulfill({ json: { media: 1 } }));
  await page.route(optimizerUrl, (route) => {
    const count = route.request().postDataJSON().provas_que_quero.length;
    return route.fulfill({
      json: {
        notas: {
          provas: Array.from({ length: count }, () => ({ valor: 6 })),
          trabalhos: [],
        },
      },
    });
  });
  await page.reload();
  await page.getByRole("button", { name: /MAT Matemática/ }).click();
  await page.getByRole("tab", { name: "Quanto preciso?" }).click();
  await page.getByRole("button", { name: "Calcular notas" }).click();
  const status = page.getByRole("dialog").getByRole("status");
  await expect(status.getByText("6 avaliações")).toBeVisible();
  await expect(page.getByPlaceholder("6,00")).toHaveCount(6);
  await expect(
    page.getByRole("button", { name: "Preencher notas sugeridas" }),
  ).toBeInViewport();
  await expect(status.getByText("6,00")).toHaveCount(0);
  await page.getByRole("spinbutton", { name: "P1" }).fill("6");
  await expect(page.getByPlaceholder("6,00")).toHaveCount(0);
  await page.getByRole("button", { name: "Calcular notas" }).click();
  await expect(status.getByText("5 avaliações")).toBeVisible();
  await expect(page.getByPlaceholder("6,00")).toHaveCount(5);
});

test("reordena matérias pelo teclado e restaura ordem personalizada", async ({
  page,
}) => {
  const cards = page.getByRole("button", { name: /^Reordenar / });
  await expect(cards.nth(0)).toHaveAccessibleName("Reordenar Matemática (MAT)");
  await expect(cards.nth(1)).toHaveAccessibleName(
    "Reordenar Programação (PRO)",
  );
  const handle = page.getByRole("button", {
    name: "Reordenar Matemática (MAT)",
  });
  await handle.focus();
  await page.keyboard.press("Space");
  await expect(page.getByRole("status")).toContainText("posição de MAT");
  await expect(async () => {
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("status")).toContainText("posição de PRO", {
      timeout: 250,
    });
  }).toPass();
  await page.keyboard.press("Space");
  await expect(cards.nth(0)).toHaveAccessibleName(
    "Reordenar Programação (PRO)",
  );
  await expect(cards.nth(1)).toHaveAccessibleName("Reordenar Matemática (MAT)");
  await page.reload();
  await expect(cards.nth(0)).toHaveAccessibleName(
    "Reordenar Programação (PRO)",
  );
  await expect(cards.nth(1)).toHaveAccessibleName("Reordenar Matemática (MAT)");
  await page.getByRole("button", { name: "Adicionar matérias" }).click();
  await page.getByRole("checkbox", { name: /Álgebra/ }).check();
  await page.getByRole("button", { name: "Adicionar 1 matéria" }).click();
  await expect(cards).toHaveCount(3);
  await expect(cards.nth(0)).toHaveAccessibleName(
    "Reordenar Programação (PRO)",
  );
  await expect(cards.nth(1)).toHaveAccessibleName("Reordenar Matemática (MAT)");
  await expect(cards.nth(2)).toHaveAccessibleName("Reordenar Álgebra (ALG)");
  await page.getByLabel("Ano").selectOption("2");
  await page.getByLabel("Ano").selectOption("1");
  await expect(cards.nth(0)).toHaveAccessibleName("Reordenar Matemática (MAT)");
  await expect(cards.nth(1)).toHaveAccessibleName(
    "Reordenar Programação (PRO)",
  );
});

test("indica aprovação e risco conforme média e avaliações preenchidas", async ({
  page,
}) => {
  await page.route(catalogSubjectsUrl, (route) =>
    route.fulfill({
      json: {
        ...subjects,
        MAT: {
          ...subjects.MAT,
          examWeight: 50,
          assignmentWeight: 50,
          exams: ["P1", "P2"].map((name) => ({ name, weight: 1 })),
          assignments: ["T1", "T2"].map((name) => ({ name, weight: 1 })),
        },
      },
    }),
  );
  let media = 4;
  await page.route(meanUrl, (route) => route.fulfill({ json: { media } }));
  await page.reload();
  const card = page.getByRole("button", { name: /MAT Matemática/ });
  await expect(card).not.toContainText(/Aprovado|Em risco/);
  await card.click();
  await page.getByRole("spinbutton", { name: "P1" }).fill("8");
  await page.getByRole("spinbutton", { name: "P2" }).fill("8");
  await page.getByRole("button", { name: "Calcular média" }).click();
  await expect(page.getByRole("dialog").getByRole("status")).toContainText(
    "4,00",
  );
  await page.getByRole("button", { name: "Fechar" }).click();
  await expect(card).not.toContainText(/Aprovado|Em risco/);
  await card.click();
  await page.getByRole("spinbutton", { name: "T1" }).fill("0");
  await page.getByRole("button", { name: "Calcular média" }).click();
  await expect(page.getByRole("dialog").getByRole("status")).toContainText(
    "4,00",
  );
  await page.getByRole("button", { name: "Fechar" }).click();
  await expect(card).toContainText("Em risco");
  await card.click();
  await page.getByRole("spinbutton", { name: "T2" }).fill("8");
  await page.getByRole("button", { name: "Fechar" }).click();
  await expect(card).toContainText("Calculando média…");
  await expect(card).not.toContainText(/Aprovado|Em risco/);
  media = 6;
  await card.click();
  await page.getByRole("button", { name: "Calcular média" }).click();
  await expect(page.getByRole("dialog").getByRole("status")).toContainText(
    "6,00",
  );
  await page.getByRole("button", { name: "Fechar" }).click();
  await expect(card).toContainText("Aprovado");
  await page.reload();
  await expect(card).toContainText("Aprovado");
});

test("atualiza automaticamente após editar e identifica reprovação", async ({
  page,
}) => {
  const requests: number[] = [];
  await page.route(meanUrl, async (route) => {
    const body = route.request().postDataJSON();
    const grade = body.provas_que_tenho[0].valor;
    requests.push(grade);
    await route.fulfill({ json: { media: grade } });
  });
  const card = page.getByRole("button", { name: /MAT Matemática/ });
  await card.click();
  const grade = page.getByRole("spinbutton", { name: "P1" });
  await grade.fill("5");
  await grade.fill("5.8");
  await expect(page.getByRole("dialog").getByRole("status")).toContainText(
    "5,80",
  );
  expect(requests).toEqual([5.8]);
  await page.getByRole("button", { name: "Fechar" }).click();
  await expect(card).toContainText("Reprovado");
  await expect(card).not.toContainText("Em risco");
  await card.click();
  await grade.fill("5.9");
  await page.getByRole("button", { name: "Fechar" }).click();
  await expect(card).toContainText("5,90");
  await expect(card).toContainText("Em risco");
  await expect(card).not.toContainText("Reprovado");
  await card.click();
  await grade.fill("6");
  await page.getByRole("button", { name: "Fechar" }).click();
  await expect(card).toContainText("Aprovado");
  expect(requests).toEqual([5.8, 5.9, 6]);
});

test("mantém média com indicador durante debounce e resposta pendente", async ({
  page,
}) => {
  let finish: (() => void) | undefined;
  await page.route(meanUrl, async (route) => {
    const value = route.request().postDataJSON().provas_que_tenho[0].valor;
    if (value === 8) {
      await new Promise<void>((resolve) => {
        finish = resolve;
      });
    }
    await route.fulfill({ json: { media: value } });
  });
  const card = page.getByRole("button", { name: /MAT Matemática/ });
  await card.click();
  const grade = page.getByRole("spinbutton", { name: "P1" });
  const status = page.getByRole("dialog").getByRole("status");
  await grade.fill("6");
  await expect(status).toContainText("Calculando média…");
  await expect(status).toContainText("6,00");
  await grade.fill("8");
  await expect(status).toContainText("Calculando média…");
  await expect(status).toContainText("6,00");
  await page.getByRole("button", { name: "Fechar" }).click();
  await expect(card).toContainText("Calculando média…");
  await expect(card).toContainText("6,00");
  await expect.poll(() => Boolean(finish)).toBe(true);
  await expect(card).toContainText("Calculando média…");
  finish?.();
  await expect(card).toContainText("8,00");
  await expect(card).not.toContainText("Calculando média…");
});

test("ignora cálculo automático atrasado após edição mais recente", async ({
  page,
}) => {
  let finishFirst: (() => void) | undefined;
  await page.route(meanUrl, async (route) => {
    const value = route.request().postDataJSON().provas_que_tenho[0].valor;
    if (value === 4) {
      await new Promise<void>((resolve) => {
        finishFirst = resolve;
      });
    }
    await route.fulfill({ json: { media: value } });
  });
  const card = page.getByRole("button", { name: /MAT Matemática/ });
  await card.click();
  const grade = page.getByRole("spinbutton", { name: "P1" });
  await grade.fill("4");
  await expect.poll(() => Boolean(finishFirst)).toBe(true);
  await grade.fill("8");
  await expect(page.getByRole("dialog").getByRole("status")).toContainText(
    "8,00",
  );
  const response = page.waitForResponse(
    (response) =>
      response.url().includes("calculate-mean") &&
      response.request().postDataJSON().provas_que_tenho[0].valor === 4,
  );
  finishFirst?.();
  await response;
  await page.getByRole("button", { name: "Fechar" }).click();
  await expect(card).toContainText("8,00");
  await expect(card).toContainText("Aprovado");
  await expect(card).not.toContainText("Desatualizada");
});
