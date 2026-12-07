import { randomBytes } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { demoAccounts, seedDemo } from "./demo.mjs";
import {
  migrateDatabase,
  openDatabase,
  privateDir,
  projectDir,
} from "../lib/database.mjs";

const native = process.argv.includes("--native");
if (native && !process.env.CD_DATABASE_URL)
  throw new Error("CD_DATABASE_URL es necesario para el modo nativo.");
await mkdir(privateDir, { recursive: true });
const labels = {
  analyst: "Analista documental",
  auditor: "Jefatura de Seguridad",
  admin: "Administración del sistema",
  reader: "Docente evaluador",
};
const keyfile = path.join(
  privateDir,
  native ? "demo-native.json" : "demo-embedded.json",
);
let config;
try {
  config = JSON.parse(await readFile(keyfile, "utf8"));
} catch (error) {
  if (error.code !== "ENOENT") throw error;
  config = {
    key: randomBytes(32).toString("base64url"),
    credentials: Object.fromEntries(
      demoAccounts.map(({ email }) => [
        email,
        randomBytes(18).toString("base64url"),
      ]),
    ),
  };
  await writeFile(keyfile, JSON.stringify(config, null, 2), {
    mode: 0o600,
    flag: "wx",
  });
}
const db = await openDatabase({
  connectionString: native ? process.env.CD_DATABASE_URL : undefined,
});
try {
  await migrateDatabase(db, { embedded: !native });
  const created = await seedDemo(db, config.credentials);
  if (created) {
    const entries = demoAccounts.map(({ name, role, email }) =>
      [
        name + " · " + labels[role],
        email,
        "Contraseña inicial: " + config.credentials[email],
      ].join("\n"),
    );
    await writeFile(
      path.join(privateDir, "accesos-demo.txt"),
      entries.join("\n\n") +
        "\n\nAdministración del sistema y Jefatura de Seguridad configuran TOTP al iniciar sesión.\n",
      { mode: 0o600 },
    );
  }
  const env = [
    "CD_MODE=local",
    "APP_URL=http://127.0.0.1:3000",
    "CD_LOCAL_ENCRYPTION_KEY=" + config.key,
  ];
  if (native) env.push("CD_DATABASE_URL=" + process.env.CD_DATABASE_URL);
  await writeFile(path.join(projectDir, ".env.local"), env.join("\n") + "\n", {
    flag: "wx",
    mode: 0o600,
  }).catch((error) => {
    if (error.code !== "EEXIST") throw error;
    console.log(".env.local ya existe. Se conserva su configuración.");
  });
  console.log(
    created
      ? "Base preparada. Accesos de prueba en .data/accesos-demo.txt."
      : "La base de prueba ya está preparada.",
  );
} finally {
  await db.close();
}
