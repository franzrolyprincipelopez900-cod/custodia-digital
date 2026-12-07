import test from "node:test";
import assert from "node:assert/strict";
import { practiceNote, readPracticeNote } from "../lib/practice-note.ts";

test("el checklist recupera los resultados tras la normalización de saltos en multipart", () => {
  const results = [
    { label: "Firma RSA-PSS del PDF", passed: true },
    { label: "Certificado libre de revocación", passed: false },
  ];
  const note = practiceNote("C13", results);
  assert.deepEqual(readPracticeNote(note), results);
  assert.deepEqual(readPracticeNote(note.replaceAll("\n", "\r\n")), results);
  assert.equal(readPracticeNote(practiceNote("C13")), null);
  assert.equal(readPracticeNote("Nota histórica del analista"), null);
});
