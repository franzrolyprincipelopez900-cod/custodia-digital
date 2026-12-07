import { test } from "node:test";
import assert from "node:assert/strict";
import { PDFDocument } from "pdf-lib";
import {
  accessExample,
  evaluateMethods,
  isAccessExample,
  pcmTolerance,
} from "../lib/risk-methods.ts";
import { practicePdf } from "../lib/lab-pdf.ts";
import { mutations } from "../lib/contracts.ts";

test("el ejemplo documental produce tres medidas con unidades y decisiones independientes", () => {
  const result = evaluateMethods(accessExample);
  assert.deepEqual(
    [result.impact, result.inherent, result.residual],
    [6, 12, 3],
  );
  assert.equal(result.octaveScore, 34);
  assert.deepEqual(result.mainAreas, ["Privacidad de los titulares"]);
  assert.equal(result.exposure, 16);
  assert.equal(result.tolerance.name, "Tolerable");
  assert.equal(
    evaluateMethods({ ...accessExample, efficacy: 100 }).residual,
    0,
  );
  assert.equal(
    evaluateMethods({ ...accessExample, degradation: 0 }).inherent,
    0,
  );
  assert.ok(isAccessExample("ACC-021 · Acceso residual tras reasignación"));
  assert.ok(!isAccessExample("Riesgo sin valorar"));
});

test("los cuatro intervalos de tolerancia respetan los límites de la tabla 8 de PCM", () => {
  assert.deepEqual(
    [1, 4, 5, 9, 10, 16, 17, 25].map((n) => pcmTolerance(n).name),
    [
      "Aceptable",
      "Aceptable",
      "Adecuado",
      "Adecuado",
      "Tolerable",
      "Tolerable",
      "Inaceptable",
      "Inaceptable",
    ],
  );
});

test("el contrato acepta las valoraciones del formulario y exige ingresar los ceros deliberadamente", () => {
  const fields = Object.fromEntries(
    Object.entries(accessExample).map(([k, v]) => [k, String(v)]),
  );
  const input = {
    ...fields,
    id: "b9738af1-7470-4e25-9829-d0456427b4bb",
    version: "2",
    degradation: "0",
    frequency: "0.01",
  };
  const schema = mutations["risk.methods"];
  assert.equal(schema.parse(input).frequency, 0.01);
  assert.equal(schema.parse(input).degradation, 0);
  for (const overrides of [
    { degradation: " " },
    { efficacy: null },
    { frequency: "0.001" },
    { asset_value: "0" },
    { pcm_impact: "6" },
  ]) {
    assert.equal(schema.safeParse({ ...input, ...overrides }).success, false);
  }
});

test("una ficha extensa de riesgo se distribuye en páginas completas, incluso con texto libre", async () => {
  const bytes = await practicePdf("Análisis de riesgos del expediente", [
    "Caracteres de usuario: 🙂 →",
    ...Array.from(
      { length: 35 },
      (_, i) => i + " · " + "valoración ".repeat(30),
    ),
    "a".repeat(600),
  ]);
  assert.ok((await PDFDocument.load(bytes)).getPageCount() > 2);
});
