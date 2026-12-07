import assert from "node:assert/strict";
import test from "node:test";
import { PDFDocument } from "pdf-lib";
import fixture from "../lib/lab-fixture.json" with { type: "json" };
import {
  checkPracticeCertificates,
  verifyPracticeCrl,
} from "../lib/lab-certificates.mjs";
import {
  createRecipient,
  demonstrateCaesarExchange,
  demonstrateExchange,
  protectPdf,
  recoverPdf,
  fetchCasePdf,
  sha256,
  shiftLetters,
  signPracticePdf,
  verifyPracticePdf,
} from "../lib/lab-documents.mjs";
import {
  signCertifiedPdf,
  verifyCertifiedPdf,
} from "../lib/lab-certified-pdf.mjs";

async function document(text) {
  const pdf = await PDFDocument.create();
  pdf.addPage().drawText(text);
  return pdf.save();
}

test("C13 y C14 procesan los mismos bytes autenticados de C05 y rechazan una fuente divergente", async () => {
  const original = await document(
    "Manifiesto del expediente de Mesa de Partes",
  );
  const evidence = {
    id: "88000000-0000-4000-8000-000000000005",
    sha256: await sha256(original),
  };
  const load = async (url, options) => {
    assert.equal(url, "/api/evidencia/" + evidence.id);
    assert.equal(options.credentials, "same-origin");
    assert.equal(options.cache, "no-store");
    return new Response(original);
  };
  const pdf = await fetchCasePdf(evidence, load);
  const signed = await signCertifiedPdf(pdf);
  const certificate = await verifyCertifiedPdf(
    pdf,
    signed.detached,
    signed.trust,
    signed.fingerprint,
  );
  const exchange = await demonstrateExchange(pdf);
  assert.equal(certificate.pdfSha256, evidence.sha256);
  assert.equal(exchange.recovered, evidence.sha256);
  await assert.rejects(
    fetchCasePdf({ ...evidence, sha256: "0".repeat(64) }, load),
    /difiere de C05/,
  );
  await assert.rejects(
    fetchCasePdf(evidence, async () => new Response(null, { status: 409 })),
    /huella.*cambió/,
  );
  await assert.rejects(
    fetchCasePdf(evidence, async () => new Response(null, { status: 403 })),
    /sesión y tus permisos/,
  );
});

test("el intercambio PDF exige la llave privada esperada y detecta alteraciones", async () => {
  const original = await document("Acta de la mesa de partes");
  const result = await demonstrateExchange(original);
  assert.equal(result.digest, result.recovered);
  assert.notEqual(result.digest, result.transformedDigest);
  assert.notEqual(result.ciphertextDigest, result.transformedDigest);
  assert.equal(result.wrongKeyBlocked, true);
  assert.equal(result.tamperBlocked, true);
  assert.equal(result.privateExportBlocked, true);
  assert.notEqual(result.recipient, result.other);

  const receiver = await createRecipient();
  const envelope = await protectPdf(original, receiver.publicKey);
  assert.equal(
    new TextDecoder().decode(envelope.subarray(0, 12)),
    "CD-RSAOAEP-2",
  );
  assert.deepEqual(await recoverPdf(envelope, receiver.privateKey), original);
  assert.notDeepEqual(await protectPdf(original, receiver.publicKey), envelope);
  const corrupted = envelope.slice();
  corrupted[0] ^= 1;
  await assert.rejects(
    recoverPdf(corrupted, receiver.privateKey),
    /formato inválido/,
  );
  const downgrade = envelope.slice();
  downgrade[11] = "1".charCodeAt(0);
  await assert.rejects(recoverPdf(downgrade, receiver.privateKey), /alterado/);
  await assert.rejects(
    protectPdf(new Uint8Array([1, 2, 3]), receiver.publicKey),
    /Selecciona un PDF/,
  );
});

test("el receptor conserva sobres antiguos y César conserva todos los bytes binarios", async () => {
  const alphabet = Uint8Array.from({ length: 256 }, (_, index) => index);
  assert.deepEqual(shiftLetters(shiftLetters(alphabet, 3), -3), alphabet);
  const pdf = await document("PDF del formato anterior");
  const receiver = await createRecipient();
  const publicKey = await crypto.subtle.importKey(
    "spki",
    Buffer.from(receiver.publicKey, "base64"),
    { name: "RSA-OAEP", hash: "SHA-256" },
    false,
    ["wrapKey"],
  );
  const aes = await crypto.subtle.generateKey(
    { name: "AES-GCM", length: 256 },
    true,
    ["encrypt"],
  );
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const wrapped = await crypto.subtle.wrapKey(
    "raw",
    aes,
    publicKey,
    "RSA-OAEP",
  );
  const legacy = Buffer.concat([
    Buffer.from("CD-RSAOAEP-1"),
    iv,
    new Uint8Array(wrapped),
  ]);
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: legacy },
    aes,
    pdf,
  );
  const envelope = Buffer.concat([legacy, new Uint8Array(ciphertext)]);
  assert.deepEqual(await recoverPdf(envelope, receiver.privateKey), pdf);
});

test("el ejercicio original conserva la recuperación con César, AES y RSA", async () => {
  const result = await demonstrateCaesarExchange("Acta CD-001 á");
  assert.equal(result.transformed, "Dfwd FG-001 á");
  assert.equal(result.recovered, "Acta CD-001 á");
});

test("la firma PDF exige la copia original y la huella compartida por el firmante", async () => {
  const original = await document("Acta original");
  const changed = await document("Acta con modificaciones");
  const signature = await signPracticePdf(original);
  assert.equal(
    (
      await verifyPracticePdf(
        original,
        signature.detached,
        signature.fingerprint,
      )
    ).status,
    "valid",
  );
  assert.equal(
    (
      await verifyPracticePdf(
        changed,
        signature.detached,
        signature.fingerprint,
      )
    ).status,
    "invalid",
  );
  assert.equal(
    (await verifyPracticePdf(original, signature.detached, "f".repeat(64)))
      .status,
    "different-key",
  );
  await assert.rejects(
    verifyPracticePdf(original, "null", signature.fingerprint),
    /formato inválido/,
  );
});

test("un certificado vigente se rechaza tras entrar en la lista de revocación", async () => {
  const { certificates, verifies, alteredVerifies, revokedSignatureAccepted } =
    await checkPracticeCertificates(fixture);
  assert.deepEqual(
    certificates.map((x) => x.accepted),
    [true, false, true, false, false],
  );
  assert.equal(certificates[0].serial, certificates[1].serial);
  assert.equal(
    certificates[0].certificateSha256,
    await sha256(Buffer.from(fixture.valid, "base64")),
  );
  assert.equal(
    certificates[0].certificateSha256,
    certificates[1].certificateSha256,
  );
  assert.notEqual(
    certificates[0].certificateSha256,
    certificates[2].certificateSha256,
  );
  assert.equal(certificates[1].dateValid, true);
  assert.equal(certificates[1].revoked, true);
  assert.notEqual(certificates[1].serial, certificates[2].serial);
  assert.equal(certificates[3].dateValid, false);
  assert.equal(certificates[4].chainValid, false);
  assert.equal(verifies, true);
  assert.equal(alteredVerifies, false);
  assert.equal(revokedSignatureAccepted, false);
});

test("el PDF exige firma, CA anclada, cadena, vigencia y última CRL conocida", async () => {
  const pdf = await document("Constancia firmada con certificado academico");
  const [signed, other] = await Promise.all([
    signCertifiedPdf(pdf),
    signCertifiedPdf(pdf),
  ]);
  const inspect = (signature, trust, expected, date, minimum) =>
    verifyCertifiedPdf(pdf, signature, trust, expected, date, minimum);
  const before = await inspect(
    signed.detached,
    signed.trust,
    signed.fingerprint,
  );
  assert.equal(before.accepted, true);
  assert.equal(before.signatureValid, true);
  assert.equal(before.revoked, false);
  assert.equal(before.crlNumber, 1);
  assert.equal(
    before.certificateSha256,
    await sha256(
      Buffer.from(JSON.parse(signed.detached).certificate, "base64"),
    ),
  );

  const alteredPdf = await document("Contenido distinto");
  assert.equal(
    (
      await verifyCertifiedPdf(
        alteredPdf,
        signed.detached,
        signed.trust,
        signed.fingerprint,
      )
    ).signatureValid,
    false,
  );
  assert.equal(
    (await inspect(signed.detached, signed.trust, other.fingerprint)).accepted,
    false,
  );
  assert.equal(
    (await inspect(signed.detached, other.trust, other.fingerprint)).chain,
    false,
  );
  const expired = await inspect(
    signed.detached,
    signed.trust,
    signed.fingerprint,
    new Date(Date.now() + 2 * 86400000),
  );
  assert.equal(expired.current, false);
  assert.equal(expired.crlValid, false);
  const expiredList = await inspect(
    signed.detached,
    signed.trust,
    signed.fingerprint,
    new Date(Date.now() + 7200000),
  );
  assert.equal(expiredList.current, true);
  assert.equal(expiredList.crlValid, false);
  const tampered = JSON.parse(signed.trust);
  const list = Buffer.from(tampered.crl, "base64");
  list[list.length - 1] ^= 1;
  tampered.crl = list.toString("base64");
  assert.equal(
    (
      await inspect(
        signed.detached,
        JSON.stringify(tampered),
        signed.fingerprint,
      )
    ).crlValid,
    false,
  );
  const revoked = await inspect(
    signed.detached,
    await signed.revoke(),
    signed.fingerprint,
  );
  assert.equal(revoked.crlNumber, 2);
  assert.equal(revoked.revoked, true);
  assert.equal(revoked.signatureValid, true);
  assert.equal(revoked.accepted, false);
  const olderList = await inspect(
    signed.detached,
    signed.trust,
    signed.fingerprint,
    new Date(),
    revoked.crlNumber,
  );
  assert.equal(olderList.crlValid, false);
  assert.equal(olderList.accepted, false);
  const broken = JSON.parse(signed.detached);
  broken.certificate = Buffer.concat([
    Buffer.from(broken.certificate, "base64"),
    Buffer.alloc(1),
  ]).toString("base64");
  await assert.rejects(
    inspect(JSON.stringify(broken), signed.trust, signed.fingerprint),
    /DER válido/,
  );
});

test("el verificador rechaza una CRL caducada o con una firma alterada", async () => {
  const altered = Buffer.from(fixture.after, "base64");
  altered[altered.length - 1] ^= 1;
  await assert.rejects(
    verifyPracticeCrl(
      altered.toString("base64"),
      fixture.root,
      new Date(fixture.afterDate),
    ),
    /no es válida/,
  );
  await assert.rejects(
    verifyPracticeCrl(
      fixture.before,
      fixture.root,
      new Date(fixture.afterDate),
    ),
    /no es válida/,
  );
});
