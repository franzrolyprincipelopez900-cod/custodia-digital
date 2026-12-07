import {
  BasicConstraints,
  Certificate,
  CertificateRevocationList,
  Extension,
  Extensions,
  AttributeTypeAndValue,
  RelativeDistinguishedNames,
  RevokedCertificate,
  Time,
} from "pkijs";
import { BitString, Integer, Utf8String, fromBER } from "asn1js";
import { requirePdf, sha256 } from "./lab-documents.mjs";

const hour = 3600000;
const packetLimit = 16384;
const pss = { name: "RSA-PSS", saltLength: 32 };
const constraints = "2.5.29.19";
const usage = "2.5.29.15";
const caFormat = "custodia-ca-crl-1";
const signatureFormat = "custodia-pdf-x509-1";
const toBase64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)));

function decode(value) {
  if (
    typeof value !== "string" ||
    !value.length ||
    value.length > packetLimit ||
    !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(
      value,
    )
  ) {
    throw new Error(
      "El archivo contiene datos públicos con un formato inválido.",
    );
  }
  return Uint8Array.from(atob(value), (ch) => ch.charCodeAt(0));
}

function packet(text, format) {
  if (typeof text === "string" && text.length <= packetLimit) {
    try {
      const value = JSON.parse(text);
      if (value?.format === format) return value;
    } catch {
      /* Mostrar el formato esperado. */
    }
  }
  throw new Error("Selecciona el archivo de la práctica correspondiente.");
}

function parseDer(bytes, Type) {
  const parsed = fromBER(bytes);
  if (parsed.offset !== bytes.length)
    throw new Error(
      "Selecciona un certificado o una CRL en formato DER válido.",
    );
  return new Type({ schema: parsed.result });
}

function name(value) {
  return new RelativeDistinguishedNames({
    typesAndValues: [
      new AttributeTypeAndValue({
        type: "2.5.4.3",
        value: new Utf8String({ value }),
      }),
    ],
  });
}

function extension(id, value) {
  return new Extension({
    extnID: id,
    critical: true,
    extnValue: value.toBER(false),
  });
}

function keys(algorithm) {
  return crypto.subtle.generateKey(
    {
      name: algorithm,
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: "SHA-256",
    },
    false,
    ["sign", "verify"],
  );
}

async function issue(publicKey, subject, issuer, signingKey, now, isAuthority) {
  const cert = new Certificate();
  const serial = crypto.getRandomValues(new Uint8Array(16));
  serial[0] = (serial[0] & 0x7e) | 1;
  cert.version = 2;
  cert.serialNumber = new Integer({ valueHex: serial.buffer });
  cert.subject = subject;
  cert.issuer = issuer;
  cert.notBefore.value = new Date(now - 60000);
  cert.notAfter.value = new Date(now + 24 * hour);
  await cert.subjectPublicKeyInfo.importKey(publicKey);
  cert.extensions = [
    extension(
      constraints,
      new BasicConstraints(
        isAuthority ? { cA: true, pathLenConstraint: 0 } : {},
      ).toSchema(),
    ),
    extension(
      usage,
      new BitString({
        unusedBits: isAuthority ? 1 : 7,
        valueHex: new Uint8Array([isAuthority ? 0x06 : 0x80]).buffer,
      }),
    ),
  ];
  await cert.sign(signingKey, "SHA-256");
  return cert;
}

async function publishList(authority, privateKey, revoked, now) {
  const list = new CertificateRevocationList({
    version: 1,
    issuer: authority.subject,
    thisUpdate: new Time({ value: new Date(now) }),
    nextUpdate: new Time({ value: new Date(now + hour) }),
    crlExtensions: new Extensions({
      extensions: [
        new Extension({
          extnID: "2.5.29.20",
          extnValue: new Integer({ value: revoked ? 2 : 1 }).toBER(false),
        }),
      ],
    }),
  });
  if (revoked)
    list.revokedCertificates = [
      new RevokedCertificate({
        userCertificate: revoked.serialNumber,
        revocationDate: new Time({ value: new Date(now) }),
      }),
    ];
  await list.sign(privateKey, "SHA-256");
  return JSON.stringify({
    format: caFormat,
    authority: toBase64(authority.toSchema().toBER(false)),
    crl: toBase64(list.toSchema().toBER(false)),
  });
}

/** @param {Uint8Array<ArrayBuffer>} pdf */
export async function signCertifiedPdf(pdf) {
  requirePdf(pdf);
  const [caKeys, signer] = await Promise.all([
    keys("RSASSA-PKCS1-v1_5"),
    keys("RSA-PSS"),
  ]);
  const now = Date.now();
  const authorityName = name("Custodia Digital - CA de practica");
  const authority = await issue(
    caKeys.publicKey,
    authorityName,
    authorityName,
    caKeys.privateKey,
    now,
    true,
  );
  const leaf = await issue(
    signer.publicKey,
    name("Firmante de practica"),
    authority.subject,
    caKeys.privateKey,
    now,
    false,
  );
  const signature = await crypto.subtle.sign(pss, signer.privateKey, pdf);
  const detached = JSON.stringify({
    format: signatureFormat,
    certificate: toBase64(leaf.toSchema().toBER(false)),
    signature: toBase64(signature),
  });
  return {
    fingerprint: await sha256(
      new Uint8Array(authority.toSchema().toBER(false)),
    ),
    detached,
    trust: await publishList(authority, caKeys.privateKey, undefined, now),
    revoke: () => publishList(authority, caKeys.privateKey, leaf, Date.now()),
  };
}

function hasProfile(cert, isAuthority) {
  const items = cert.extensions ?? [];
  const basic = items.find((item) => item.extnID === constraints);
  const keyUsage = items.find((item) => item.extnID === usage);
  if (
    !basic?.critical ||
    !keyUsage?.critical ||
    items.some((item) => item.critical && item !== basic && item !== keyUsage)
  )
    return false;
  const bc = new BasicConstraints({
    schema: fromBER(basic.extnValue.valueBlock.valueHexView).result,
  });
  const bits = fromBER(keyUsage.extnValue.valueBlock.valueHexView).result;
  return (
    cert.version === 2 &&
    bc.cA === isAuthority &&
    (!isAuthority || bc.pathLenConstraint === 0) &&
    bits instanceof BitString &&
    bits.valueBlock.valueHexView.length === 1 &&
    bits.valueBlock.valueHexView[0] === (isAuthority ? 0x06 : 0x80)
  );
}

/** Valida el perfil cerrado de una CA raíz y su firmante para la fecha de la consulta.
 * @param {Uint8Array<ArrayBuffer>} pdf @param {string} detached @param {string} trust @param {string} expected @param {Date} date @param {number} minimumList Número más reciente que el verificador ya observó para esta CA. */
export async function verifyCertifiedPdf(
  pdf,
  detached,
  trust,
  expected,
  date = new Date(),
  minimumList = 0,
) {
  requirePdf(pdf);
  const pinned = expected.trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(pinned))
    throw new Error("Ingresa los 64 caracteres de la huella SHA-256 de la CA.");
  const signed = packet(detached, signatureFormat);
  const bundle = packet(trust, caFormat);
  const leafDer = decode(signed.certificate);
  const rootDer = decode(bundle.authority);
  const signature = decode(signed.signature);
  const leaf = parseDer(leafDer, Certificate);
  const root = parseDer(rootDer, Certificate);
  const crl = parseDer(decode(bundle.crl), CertificateRevocationList);
  const rootFingerprint = await sha256(rootDer);
  const rootPinned = rootFingerprint === pinned;
  const chain =
    hasProfile(root, true) &&
    hasProfile(leaf, false) &&
    root.subject.isEqual(root.issuer) &&
    root.subject.isEqual(leaf.issuer) &&
    (await root.verify(root)) &&
    (await leaf.verify(root));
  const validAt = (cert) =>
    cert.notBefore.value <= date && date <= cert.notAfter.value;
  const current = validAt(root) && validAt(leaf);
  const numberExtension = crl.crlExtensions?.extensions.find(
    (ext) => ext.extnID === "2.5.29.20",
  );
  const number =
    numberExtension &&
    fromBER(numberExtension.extnValue.valueBlock.valueHexView).result;
  const crlNumber = number instanceof Integer ? number.valueBlock.valueDec : 0;
  const crlValid =
    Number.isSafeInteger(crlNumber) &&
    crlNumber > 0 &&
    crlNumber >= minimumList &&
    root.subject.isEqual(crl.issuer) &&
    !!crl.nextUpdate &&
    crl.thisUpdate.value <= date &&
    date < crl.nextUpdate.value &&
    (await crl.verify({ issuerCertificate: root }));
  const revoked =
    crlValid && chain && rootPinned ? crl.isCertificateRevoked(leaf) : null;
  const publicKey = await crypto.subtle.importKey(
    "spki",
    leaf.subjectPublicKeyInfo.toSchema().toBER(false),
    { name: "RSA-PSS", hash: "SHA-256" },
    false,
    ["verify"],
  );
  const signatureValid =
    signature.length === 256 &&
    publicKey.algorithm.modulusLength === 2048 &&
    (await crypto.subtle.verify(pss, publicKey, signature, pdf));
  return {
    accepted:
      rootPinned &&
      chain &&
      current &&
      crlValid &&
      revoked === false &&
      signatureValid,
    rootPinned,
    chain,
    current,
    crlValid,
    crlNumber,
    revoked,
    signatureValid,
    rootFingerprint,
    certificateSha256: await sha256(leafDer),
    pdfSha256: await sha256(pdf),
    nextUpdate: crl.nextUpdate?.value.toISOString(),
    checkedAt: date.toISOString(),
  };
}
