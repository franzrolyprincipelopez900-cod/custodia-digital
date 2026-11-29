import assert from "node:assert/strict";
import test from "node:test";
import { PDFDocument } from "pdf-lib";
import fixture from "../lib/lab-fixture.json" with {type:"json"};
import { checkPracticeCertificates, verifyPracticeCrl } from "../lib/lab-certificates.mjs";
import { createRecipient, demonstrateCaesarExchange, demonstrateExchange, protectPdf, recoverPdf,
  signPracticePdf, verifyPracticePdf } from "../lib/lab-documents.mjs";

async function document(text) {
  const pdf = await PDFDocument.create();
  pdf.addPage().drawText(text);
  return pdf.save();
}

test("el intercambio PDF exige la llave privada esperada y detecta alteraciones",async()=>{
  const original = await document("Acta de la mesa de partes");
  const result = await demonstrateExchange(original);
  assert.equal(result.digest,result.recovered);
  assert.equal(result.wrongKeyBlocked,true);
  assert.equal(result.tamperBlocked,true);
  assert.equal(result.privateExportBlocked,true);
  assert.notEqual(result.recipient,result.other);

  const receiver = await createRecipient();
  const envelope = await protectPdf(original,receiver.publicKey);
  assert.deepEqual(await recoverPdf(envelope,receiver.privateKey),original);
  assert.notDeepEqual(await protectPdf(original,receiver.publicKey),envelope);
  const corrupted = envelope.slice();
  corrupted[0] ^= 1;
  await assert.rejects(recoverPdf(corrupted,receiver.privateKey),/formato inválido/);
  await assert.rejects(protectPdf(new Uint8Array([1,2,3]),receiver.publicKey),/Selecciona un PDF/);
});

test("el ejercicio original conserva la recuperación con César, AES y RSA",async()=>{
  const result = await demonstrateCaesarExchange("Acta CD-001 á");
  assert.equal(result.transformed,"Dfwd FG-001 á");
  assert.equal(result.recovered,"Acta CD-001 á");
});

test("la firma PDF exige la copia original y la huella compartida por el firmante",async()=>{
  const original = await document("Acta original");
  const changed = await document("Acta con modificaciones");
  const signature = await signPracticePdf(original);
  assert.equal((await verifyPracticePdf(original,signature.detached,signature.fingerprint)).status,"valid");
  assert.equal((await verifyPracticePdf(changed,signature.detached,signature.fingerprint)).status,"invalid");
  assert.equal((await verifyPracticePdf(original,signature.detached,"f".repeat(64))).status,"different-key");
  await assert.rejects(verifyPracticePdf(original,"null",signature.fingerprint),/formato inválido/);
});

test("un certificado vigente se rechaza tras entrar en la lista de revocación",async()=>{
  const {certificates,verifies,alteredVerifies,revokedSignatureAccepted} = await checkPracticeCertificates(fixture);
  assert.deepEqual(certificates.map(x=>x.accepted),[true,false,true,false,false]);
  assert.equal(certificates[0].serial,certificates[1].serial);
  assert.equal(certificates[1].dateValid,true);
  assert.equal(certificates[1].revoked,true);
  assert.notEqual(certificates[1].serial,certificates[2].serial);
  assert.equal(certificates[3].dateValid,false);
  assert.equal(certificates[4].chainValid,false);
  assert.equal(verifies,true);
  assert.equal(alteredVerifies,false);
  assert.equal(revokedSignatureAccepted,false);
});

test("el verificador rechaza una CRL caducada o con una firma alterada",async()=>{
  const altered = Buffer.from(fixture.after,"base64");
  altered[altered.length - 1] ^= 1;
  await assert.rejects(verifyPracticeCrl(altered.toString("base64"),fixture.root,new Date(fixture.afterDate)),/no es válida/);
  await assert.rejects(verifyPracticeCrl(fixture.before,fixture.root,new Date(fixture.afterDate)),/no es válida/);
});
