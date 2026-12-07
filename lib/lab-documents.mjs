export const maxPracticePdf = 3 * 1024 * 1024;
const encoder = new TextEncoder();
const legacyHeader = encoder.encode("CD-RSAOAEP-1");
const caesarHeader = encoder.encode("CD-RSAOAEP-2");
const rsaSize = 256;
const ivSize = 12;
const headerSize = legacyHeader.length + ivSize + rsaSize;
const exponent = new Uint8Array([1, 0, 1]);
const pdfMagic = encoder.encode("%PDF-");
export const maxPracticeEnvelope = maxPracticePdf + headerSize + 16;

/** @typedef {Uint8Array<ArrayBuffer>} Bytes */
/** @param {Bytes} bytes */
export async function sha256(bytes) {
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return Array.from(hash, (byte) => byte.toString(16).padStart(2, "0")).join(
    "",
  );
}

/** @param {Bytes} bytes */
export function requirePdf(bytes) {
  if (
    bytes.length > maxPracticePdf ||
    !pdfMagic.every((byte, index) => bytes[index] === byte)
  ) {
    throw new Error("Selecciona un PDF de práctica de hasta 3 MB.");
  }
}

/** @param {{id:string,sha256:string}} evidence @param {typeof fetch} request */
export async function fetchCasePdf(evidence, request = fetch) {
  const response = await request(
    "/api/evidencia/" + encodeURIComponent(evidence.id),
    {
      credentials: "same-origin",
      cache: "no-store",
      redirect: "error",
    },
  );
  if (response.status === 409)
    throw new Error(
      "La huella del adjunto C05 cambió. Revisa la evidencia del expediente.",
    );
  if (!response.ok)
    throw new Error(
      "No se pudo acceder al adjunto C05. Revisa tu sesión y tus permisos.",
    );
  const bytes = new Uint8Array(await response.arrayBuffer());
  requirePdf(bytes);
  if ((await sha256(bytes)) !== evidence.sha256.toLowerCase())
    throw new Error(
      "La huella del adjunto descargado difiere de C05. Revisa la evidencia del expediente.",
    );
  return bytes;
}

/** Desplaza las letras ASCII sin interpretar ni perder los bytes binarios del PDF.
 * @param {Bytes} bytes @param {number} shift */
export function shiftLetters(bytes, shift) {
  return bytes.map((byte) => {
    if (byte >= 65 && byte <= 90) return 65 + ((byte - 65 + shift + 26) % 26);
    if (byte >= 97 && byte <= 122) return 97 + ((byte - 97 + shift + 26) % 26);
    return byte;
  });
}

/** @param {string} algorithm @param {KeyUsage[]} usages */
async function keyPair(algorithm, usages) {
  return crypto.subtle.generateKey(
    {
      name: algorithm,
      modulusLength: rsaSize * 8,
      publicExponent: exponent,
      hash: "SHA-256",
    },
    false,
    usages,
  );
}

/** @param {CryptoKey} key */
async function exportPublic(key) {
  const bytes = new Uint8Array(await crypto.subtle.exportKey("spki", key));
  return btoa(String.fromCharCode(...bytes));
}

/** @param {string} value */
function decodeKey(value) {
  const source = value.trim();
  if (
    source.length < 300 ||
    source.length > 450 ||
    !/^[A-Za-z0-9+/]+={0,2}$/.test(source)
  ) {
    throw new Error(
      "La llave pública de práctica no tiene el formato esperado.",
    );
  }
  return Uint8Array.from(atob(source), (character) => character.charCodeAt(0));
}

/** @param {string} publicKey */
export async function publicFingerprint(publicKey) {
  return sha256(decodeKey(publicKey));
}

/** @param {string} value @param {string} algorithm @param {KeyUsage} usage */
async function importPublic(value, algorithm, usage) {
  const key = await crypto.subtle.importKey(
    "spki",
    decodeKey(value),
    { name: algorithm, hash: "SHA-256" },
    true,
    [usage],
  );
  if (
    /** @type {RsaHashedKeyAlgorithm} */ (key.algorithm).modulusLength !==
    rsaSize * 8
  ) {
    throw new Error("La práctica requiere una llave RSA de 2048 bits.");
  }
  return key;
}

export async function createRecipient() {
  const keys = await keyPair("RSA-OAEP", ["wrapKey", "unwrapKey"]);
  const publicKey = await exportPublic(keys.publicKey);
  return {
    publicKey,
    privateKey: keys.privateKey,
    fingerprint: await publicFingerprint(publicKey),
  };
}

/** @param {Bytes} pdf @param {string} recipientPublicKey */
export async function protectPdf(pdf, recipientPublicKey) {
  requirePdf(pdf);
  return protectContent(shiftLetters(pdf, 3), recipientPublicKey, caesarHeader);
}

/** @param {Bytes} bytes @param {string} recipientPublicKey @param {Bytes} magic */
async function protectContent(bytes, recipientPublicKey, magic) {
  const recipient = await importPublic(
    recipientPublicKey,
    "RSA-OAEP",
    "wrapKey",
  );
  const key = await crypto.subtle.generateKey(
    { name: "AES-GCM", length: 256 },
    true,
    ["encrypt"],
  );
  const iv = crypto.getRandomValues(new Uint8Array(ivSize));
  const wrapped = new Uint8Array(
    await crypto.subtle.wrapKey("raw", key, recipient, "RSA-OAEP"),
  );
  const header = new Uint8Array(headerSize);
  header.set(magic);
  header.set(iv, magic.length);
  header.set(wrapped, magic.length + ivSize);
  const payload = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: header },
    key,
    bytes,
  );
  const envelope = new Uint8Array(headerSize + payload.byteLength);
  envelope.set(header);
  envelope.set(new Uint8Array(payload), headerSize);
  return envelope;
}

/** @param {Bytes} bytes @param {CryptoKey} recipientPrivateKey */
export async function recoverPdf(bytes, recipientPrivateKey) {
  const recovered = await recoverContent(bytes, recipientPrivateKey);
  const pdf = hasHeader(bytes, caesarHeader)
    ? shiftLetters(recovered, -3)
    : recovered;
  requirePdf(pdf);
  return pdf;
}

/** @param {Bytes} bytes @param {Bytes} prefix */
function hasHeader(bytes, prefix) {
  return prefix.every((value, index) => bytes[index] === value);
}

/** @param {Bytes} bytes @param {CryptoKey} recipientPrivateKey */
async function recoverContent(bytes, recipientPrivateKey) {
  if (
    bytes.length <= headerSize + 16 ||
    bytes.length > maxPracticeEnvelope ||
    !(hasHeader(bytes, legacyHeader) || hasHeader(bytes, caesarHeader))
  ) {
    throw new Error("El sobre cifrado de práctica tiene un formato inválido.");
  }
  const header = bytes.subarray(0, headerSize);
  const iv = header.subarray(legacyHeader.length, legacyHeader.length + ivSize);
  const wrapped = header.subarray(legacyHeader.length + ivSize);
  let opened;
  try {
    const key = await crypto.subtle.unwrapKey(
      "raw",
      wrapped,
      recipientPrivateKey,
      "RSA-OAEP",
      "AES-GCM",
      false,
      ["decrypt"],
    );
    opened = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv, additionalData: header },
      key,
      bytes.subarray(headerSize),
    );
  } catch {
    throw new Error("El sobre fue alterado o pertenece a otra llave privada.");
  }
  return new Uint8Array(opened);
}

/** @param {Bytes} pdf */
export async function demonstrateExchange(pdf) {
  const [recipient, other] = await Promise.all([
    createRecipient(),
    createRecipient(),
  ]);
  requirePdf(pdf);
  const transformed = shiftLetters(pdf, 3);
  const protectedPdf = await protectContent(
    transformed,
    recipient.publicKey,
    caesarHeader,
  );
  const changed = protectedPdf.slice();
  changed[changed.length - 1] ^= 1;
  const [digest, recovered, wrongKeyBlocked, tamperBlocked] = await Promise.all(
    [
      sha256(pdf),
      recoverPdf(protectedPdf, recipient.privateKey).then(sha256),
      recoverPdf(protectedPdf, other.privateKey).then(
        () => false,
        () => true,
      ),
      recoverPdf(changed, recipient.privateKey).then(
        () => false,
        () => true,
      ),
    ],
  );
  return {
    digest,
    recovered,
    transformedDigest: await sha256(transformed),
    ciphertextDigest: await sha256(protectedPdf),
    wrongKeyBlocked,
    tamperBlocked,
    recipient: recipient.fingerprint,
    other: other.fingerprint,
    privateExportBlocked: !recipient.privateKey.extractable,
  };
}

/** @param {string} text @param {number} shift */
function caesar(text, shift) {
  return text.replace(/[a-z]/gi, (letter) => {
    const start = letter <= "Z" ? 65 : 97;
    return String.fromCharCode(
      start + ((letter.charCodeAt(0) - start + shift + 26) % 26),
    );
  });
}

/** @param {string} message */
export async function demonstrateCaesarExchange(message) {
  const transformed = caesar(message, 3);
  const recipient = await createRecipient();
  const envelope = await protectContent(
    encoder.encode(transformed),
    recipient.publicKey,
    legacyHeader,
  );
  const recovered = await recoverContent(envelope, recipient.privateKey);
  return {
    transformed,
    recovered: caesar(new TextDecoder().decode(recovered), -3),
    digest: await sha256(encoder.encode(message)),
  };
}

/** @param {Bytes} pdf */
export async function signPracticePdf(pdf) {
  requirePdf(pdf);
  const keys = await keyPair("RSA-PSS", ["sign", "verify"]);
  const signature = new Uint8Array(
    await crypto.subtle.sign(
      { name: "RSA-PSS", saltLength: 32 },
      keys.privateKey,
      pdf,
    ),
  );
  const publicKey = await exportPublic(keys.publicKey);
  return {
    fingerprint: await publicFingerprint(publicKey),
    detached: JSON.stringify({
      format: "custodia-firma-1",
      publicKey,
      signature: btoa(String.fromCharCode(...signature)),
    }),
  };
}

/** @param {Bytes} pdf @param {string} detached @param {string} expectedFingerprint */
export async function verifyPracticePdf(pdf, detached, expectedFingerprint) {
  requirePdf(pdf);
  if (detached.length > 2048)
    throw new Error("Selecciona un archivo de firma de Custodia Digital.");
  let data;
  try {
    data = JSON.parse(detached);
  } catch {
    throw new Error("Selecciona un archivo de firma de Custodia Digital.");
  }
  if (
    data?.format !== "custodia-firma-1" ||
    typeof data.publicKey !== "string" ||
    typeof data.signature !== "string" ||
    !/^[A-Za-z0-9+/]{342}==$/.test(data.signature)
  ) {
    throw new Error("El archivo de firma tiene un formato inválido.");
  }
  const expected = expectedFingerprint.trim().toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(expected))
    throw new Error("Ingresa la huella SHA-256 compartida por el firmante.");
  const fingerprint = await publicFingerprint(data.publicKey);
  if (fingerprint !== expected) return { status: "different-key", fingerprint };
  const key = await importPublic(data.publicKey, "RSA-PSS", "verify");
  const signature = Uint8Array.from(atob(data.signature), (character) =>
    character.charCodeAt(0),
  );
  const valid = await crypto.subtle.verify(
    { name: "RSA-PSS", saltLength: 32 },
    key,
    signature,
    pdf,
  );
  return { status: valid ? "valid" : "invalid", fingerprint };
}
