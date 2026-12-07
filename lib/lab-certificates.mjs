import { X509Certificate, constants, verify } from "node:crypto";
import { Certificate, CertificateRevocationList } from "pkijs";

/** @param {string} encoded @param {string} issuer @param {Date} date */
export async function verifyPracticeCrl(encoded, issuer, date) {
  const list = CertificateRevocationList.fromBER(
    Buffer.from(encoded, "base64"),
  );
  const root = Certificate.fromBER(Buffer.from(issuer, "base64"));
  if (
    !Number.isFinite(date.getTime()) ||
    date < list.thisUpdate.value ||
    !list.nextUpdate ||
    date >= list.nextUpdate.value ||
    !(await list.verify({ issuerCertificate: root }))
  ) {
    throw new Error(
      "La lista de revocación de práctica no es válida para la fecha del escenario.",
    );
  }
  return list;
}

/** @param {typeof import("./lab-fixture.json")} fixture */
export async function checkPracticeCertificates(fixture) {
  const root = new X509Certificate(Buffer.from(fixture.root, "base64"));
  const before = new Date(fixture.beforeDate);
  const after = new Date(fixture.afterDate);
  const [initial, updated] = await Promise.all([
    verifyPracticeCrl(fixture.before, fixture.root, before),
    verifyPracticeCrl(fixture.after, fixture.root, after),
  ]);
  /** @param {string} label @param {string} value @param {Date} date @param {CertificateRevocationList} crl */
  function inspect(label, value, date, crl) {
    const der = Buffer.from(value, "base64");
    const certificate = new X509Certificate(der);
    const hostnameValid = !!certificate.checkHost(fixture.hostname, {
      subject: "never",
    });
    const chainValid =
      root.ca &&
      root.checkIssued(root) &&
      root.verify(root.publicKey) &&
      certificate.checkIssued(root) &&
      certificate.verify(root.publicKey);
    const inTime = (/** @type {X509Certificate} */ cert) =>
      cert.validFromDate <= date && date <= cert.validToDate;
    const dateValid = inTime(root) && inTime(certificate);
    const revoked = chainValid
      ? crl.isCertificateRevoked(Certificate.fromBER(der))
      : null;
    return {
      label,
      serial: certificate.serialNumber,
      certificateSha256: certificate.fingerprint256
        .replaceAll(":", "")
        .toLowerCase(),
      dateValid,
      hostnameValid,
      chainValid,
      revoked,
      accepted: hostnameValid && chainValid && dateValid && revoked === false,
      validFrom: certificate.validFromDate.toISOString(),
      validTo: certificate.validToDate.toISOString(),
    };
  }
  const certificates = [
    inspect("Vigente antes de la revocación", fixture.valid, before, initial),
    inspect(
      "El mismo certificado tras revocarlo",
      fixture.valid,
      after,
      updated,
    ),
    inspect("Certificado de reemplazo", fixture.renewed, after, updated),
    inspect("Certificado vencido", fixture.expired, after, updated),
    inspect("Emisor no confiable", fixture.untrusted, after, updated),
  ];
  const key = {
    key: new X509Certificate(Buffer.from(fixture.valid, "base64")).publicKey,
    padding: constants.RSA_PKCS1_PSS_PADDING,
    saltLength: 32,
  };
  const signature = Buffer.from(fixture.signature, "base64");
  return {
    certificates,
    before: fixture.beforeDate,
    after: fixture.afterDate,
    revocationDate:
      updated.revokedCertificates?.[0]?.revocationDate.value.toISOString(),
    signedDocument: fixture.document,
    verifies:
      certificates[0].accepted &&
      verify("sha256", Buffer.from(fixture.document), key, signature),
    alteredVerifies: verify(
      "sha256",
      Buffer.from(fixture.document + " alterado"),
      key,
      signature,
    ),
    revokedSignatureAccepted:
      certificates[1].accepted &&
      verify("sha256", Buffer.from(fixture.document), key, signature),
    checkedAt: new Date().toISOString(),
  };
}
