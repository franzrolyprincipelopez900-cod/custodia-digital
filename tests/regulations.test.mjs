import assert from "node:assert/strict";
import test from "node:test";
import { controlEvidence, regulationResults } from "../lib/regulations.ts";

test("el artículo de confianza sobre riesgos toma el veredicto C09 y el marco agrega controles únicos", () => {
  const report = {
    checks: [
      { code: "C09", verdict: "fail" },
      { code: "C10", verdict: "pass" },
    ],
  };
  const matrix = regulationResults(report);
  assert.equal(matrix.length, 4);
  const trust = matrix.find((item) => item.id === "confianza");
  assert.equal(trust.status, "fail");
  assert.equal(
    trust.articles.find((row) => row.citation === "Art. 9.1, lit. c").status,
    "fail",
  );
  assert.equal(
    trust.articles.find((row) => row.citation === "Art. 9.1, lit. a").status,
    "pass",
  );
  assert.equal(
    trust.articles.find((row) => row.citation === "Art. 9.1, lit. b").status,
    "pending",
  );
  for (const norm of matrix) {
    assert.deepEqual(
      norm.controls,
      [...new Set(norm.articles.flatMap((row) => row.controls))].sort(),
    );
    assert.ok(
      norm.articles.every(
        (row) =>
          row.requirement &&
          row.application &&
          row.source.startsWith("https://"),
      ),
    );
  }
});

test("un control ausente en un informe anterior se conserva como pendiente", () => {
  const matrix = regulationResults({
    checks: [{ code: "C12", verdict: "pass" }],
  });
  const article = matrix
    .find((item) => item.id === "confianza")
    .articles.find((row) => row.controls.includes("C14"));
  assert.equal(article.status, "pending");
  assert.equal(
    article.checks.find((item) => item.code === "C14").check,
    undefined,
  );
});

test("se distingue el adjunto citado por auditoría del adjunto más reciente", () => {
  const evidence = [{ id: "original" }, { id: "nuevo" }];
  const reviewed = controlEvidence({
    reviews: [{ evidence_id: "original" }],
    evidence,
  });
  assert.equal(reviewed.file.id, "original");
  assert.equal(reviewed.cited, true);
  const pending = controlEvidence({ reviews: [], evidence });
  assert.equal(pending.file.id, "nuevo");
  assert.equal(pending.cited, false);
  assert.equal(controlEvidence({ reviews: [], evidence: [] }).file, undefined);
});
