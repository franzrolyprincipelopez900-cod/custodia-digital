export const maxDocumentBytes = 20 * 1024 * 1024;
const magic = new TextEncoder().encode("CDOC0001");
const saltLength = 16;
const ivLength = 12;
const headerLength = magic.length + saltLength + ivLength;
const tagLength = 16;
const maxNameLength = 255;
export const maxEnvelopeBytes =
  maxDocumentBytes + headerLength + tagLength + 2 + maxNameLength;

/** @param {string} password @param {Uint8Array<ArrayBuffer>} salt */
async function deriveKey(password, salt) {
  const material = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations: 600_000 },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

/** @param {string} filename */
function safeName(filename) {
  return filename
    .replace(/[\x00-\x1f\x7f<>:"/\\|?*\u202a-\u202e\u2066-\u2069]/g, "_")
    .trim()
    .replace(/^\.+$/, "");
}

/** @param {ArrayBuffer} document @param {string} filename @param {string} password */
export async function encryptDocument(document, filename, password) {
  if (password.length < 12 || password.length > 256)
    throw new Error("Usa una frase de 12 a 256 caracteres.");
  if (!document.byteLength || document.byteLength > maxDocumentBytes)
    throw new Error("Elige un archivo de hasta 20 MB.");
  const name = new TextEncoder().encode(safeName(filename));
  if (!name.length || name.length > maxNameLength)
    throw new Error("Usa un nombre de archivo más corto.");
  const header = new Uint8Array(headerLength);
  header.set(magic);
  const salt = crypto.getRandomValues(
    header.subarray(magic.length, magic.length + saltLength),
  );
  const iv = crypto.getRandomValues(header.subarray(magic.length + saltLength));
  const record = new Uint8Array(2 + name.length + document.byteLength);
  new DataView(record.buffer).setUint16(0, name.length);
  record.set(name, 2);
  record.set(new Uint8Array(document), 2 + name.length);
  const key = await deriveKey(password, salt);
  const encrypted = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: "AES-GCM", iv, additionalData: header },
      key,
      record,
    ),
  );
  const envelope = new Uint8Array(header.length + encrypted.length);
  envelope.set(header);
  envelope.set(encrypted, header.length);
  return envelope.buffer;
}

/** @param {ArrayBuffer} envelope @param {string} password */
export async function decryptDocument(envelope, password) {
  const bytes = new Uint8Array(envelope);
  if (!password || password.length > 256)
    throw new Error("Escribe la frase del archivo.");
  if (
    bytes.length < headerLength + tagLength + 4 ||
    bytes.length > maxEnvelopeBytes ||
    !magic.every((value, index) => bytes[index] === value)
  ) {
    throw new Error("Elige un archivo .custodia válido.");
  }
  const header = bytes.subarray(0, headerLength);
  const salt = header.subarray(magic.length, magic.length + saltLength);
  const iv = header.subarray(magic.length + saltLength);
  const key = await deriveKey(password, salt);
  let document;
  try {
    document = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv, additionalData: header },
      key,
      bytes.subarray(headerLength),
    );
  } catch {
    throw new Error("La frase es incorrecta o el archivo fue modificado.");
  }
  const length = new DataView(document).getUint16(0);
  if (
    !length ||
    length > maxNameLength ||
    document.byteLength <= 2 + length ||
    document.byteLength - 2 - length > maxDocumentBytes
  ) {
    throw new Error("El documento protegido tiene un formato inválido.");
  }
  const filename =
    safeName(new TextDecoder().decode(new Uint8Array(document, 2, length))) ||
    "documento";
  return { filename, bytes: document.slice(2 + length) };
}
