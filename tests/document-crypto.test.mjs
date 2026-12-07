import assert from "node:assert/strict";
import test from "node:test";
import { decryptDocument, encryptDocument } from "../lib/document-crypto.mjs";
import { regulationStatus } from "../lib/regulations.ts";

const phrase = "archivo de ensayo para Custodia Digital";
const source = new TextEncoder().encode(
  "Documento de ejemplo para la sustentación.",
).buffer;

test("el archivo cifra contenido y nombre y recupera los bytes originales", async () => {
  const filename = "Acta de revisión.pdf";
  const envelope = await encryptDocument(source, filename, phrase);
  const second = await encryptDocument(source, filename, phrase);
  assert.notDeepEqual(new Uint8Array(envelope), new Uint8Array(second));
  assert.equal(Buffer.from(envelope).includes(Buffer.from(filename)), false);
  assert.equal(Buffer.from(envelope).includes(Buffer.from(source)), false);
  const result = await decryptDocument(envelope, phrase);
  assert.equal(result.filename, filename);
  assert.deepEqual(result.bytes, source);
});

test("rechaza frase incorrecta, alteraciones y archivos ajenos", async () => {
  const envelope = await encryptDocument(source, "Acta.pdf", phrase);
  await assert.rejects(
    decryptDocument(envelope, "Una frase equivocada"),
    /incorrecta o el archivo fue modificado/,
  );
  const bytes = new Uint8Array(envelope);
  bytes[bytes.length - 1] ^= 1;
  await assert.rejects(
    decryptDocument(envelope, phrase),
    /incorrecta o el archivo fue modificado/,
  );
  await assert.rejects(
    decryptDocument(source, phrase),
    /archivo .custodia válido/,
  );
});

test("una brecha prevalece sobre pendientes y el verde exige revisión de los aplicables", () => {
  assert.equal(regulationStatus(["pass", "pending", "fail"]), "fail");
  assert.equal(regulationStatus(["pass", "pending", "na"]), "pending");
  assert.equal(regulationStatus(["pass", "pass", "na"]), "pass");
  assert.equal(regulationStatus(["na", "na"]), "na");
});
