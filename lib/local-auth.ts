import "server-only";
import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  randomUUID,
  scrypt,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";
import { cookies } from "next/headers";
import * as OTPAuth from "otpauth";
import {
  AppError,
  localDb,
  secureCookie,
  sessionName,
  type LocalSession,
} from "./server";
import { sha256 } from "./database.mjs";

const derive = promisify(scrypt);
const ttl = 8 * 60 * 60;
const dummyHash = "0".repeat(32) + ":" + "0".repeat(128);

async function hashPassword(password: string) {
  const salt = randomBytes(16);
  const result = (await derive(password, salt, 64)) as Buffer;
  return salt.toString("hex") + ":" + result.toString("hex");
}

async function validPassword(password: string, hash: string) {
  const [salt, digest] = hash.split(":");
  const supplied = (await derive(
    password,
    Buffer.from(salt, "hex"),
    64,
  )) as Buffer;
  return timingSafeEqual(supplied, Buffer.from(digest, "hex"));
}

function encryptionKey() {
  const key = Buffer.from(
    process.env.CD_LOCAL_ENCRYPTION_KEY || "",
    "base64url",
  );
  if (key.length !== 32)
    throw new AppError(
      "La configuración local de autenticación es inválida.",
      503,
    );
  return key;
}

function seal(secret: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const encrypted = Buffer.concat([
    cipher.update(secret, "utf8"),
    cipher.final(),
  ]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString(
    "base64url",
  );
}

function unseal(secret: string) {
  const bytes = Buffer.from(secret, "base64url");
  const decipher = createDecipheriv(
    "aes-256-gcm",
    encryptionKey(),
    bytes.subarray(0, 12),
  );
  decipher.setAuthTag(bytes.subarray(12, 28));
  return Buffer.concat([
    decipher.update(bytes.subarray(28)),
    decipher.final(),
  ]).toString("utf8");
}

function totp(secret: string, email: string) {
  return new OTPAuth.TOTP({
    issuer: "Custodia Digital",
    label: email,
    digits: 6,
    period: 30,
    algorithm: "SHA1",
    secret: OTPAuth.Secret.fromBase32(secret),
  });
}

type Db = Awaited<ReturnType<typeof localDb>>;
type Query = Pick<Db, "query">;
async function issue(
  db: Query,
  userId: string,
  aal: "aal1" | "aal2",
  expiry = ttl,
) {
  const token = randomBytes(32).toString("base64url");
  await db.query(
    "insert into local_auth.sessions(token_hash,user_id,aal,expires_at) values($1,$2,$3,now()+($4::int*interval '1 second'))",
    [sha256(token), userId, aal, expiry],
  );
  return token;
}

async function attach(token: string, maxAge: number) {
  (await cookies()).set(sessionName(), token, {
    httpOnly: true,
    sameSite: "lax",
    secure: secureCookie(),
    path: "/",
    maxAge,
  });
}

async function rateLimit(subject: string, allowed: number) {
  const db = await localDb();
  const bucket = Math.floor(Date.now() / (15 * 60 * 1000));
  const [row] = await db.query(
    "insert into local_auth.attempts(subject,window_start,attempts) values($1,$2,1) on conflict(subject,window_start) do update set attempts=local_auth.attempts.attempts+1 returning attempts",
    [sha256(subject), bucket],
  );
  if (row.attempts > allowed)
    throw new AppError("Demasiados intentos. Espera unos minutos.", 429);
}

export async function sessionFromToken(
  token: string,
): Promise<LocalSession | null> {
  const db = await localDb();
  const [s] = await db.query(
    "select s.user_id as sub,s.aal from local_auth.sessions s join cd.profiles p on p.id=s.user_id and p.active where s.token_hash=$1 and s.expires_at>now()",
    [sha256(token)],
  );
  return s ? { sub: s.sub, aal: s.aal, token } : null;
}

export async function localLogin(email: string, password: string) {
  await rateLimit("login:email:" + email, 10);
  await rateLimit("login:global", 120);
  const db = await localDb();
  const [account] = await db.query(
    "select u.id,u.password_hash,p.role,p.active from auth.users u join cd.profiles p on p.id=u.id where u.email=$1",
    [email],
  );
  const valid = await validPassword(
    password,
    account?.password_hash || dummyHash,
  );
  if (!valid || !account?.password_hash || !account.active)
    throw new AppError(
      "Correo o contraseña incorrectos, o cuenta inactiva.",
      401,
    );
  const privileged = ["admin", "auditor"].includes(account.role);
  await db.query("delete from local_auth.sessions where expires_at<=now()");
  await db.query("delete from local_auth.attempts where window_start<$1", [
    Math.floor(Date.now() / 900000) - 96,
  ]);
  const token = await issue(db, account.id, "aal1", privileged ? 15 * 60 : ttl);
  const current = (await cookies()).get(sessionName())?.value;
  if (current)
    await db.query("delete from local_auth.sessions where token_hash=$1", [
      sha256(current),
    ]);
  await attach(token, privileged ? 15 * 60 : ttl);
  return { needsMfa: privileged };
}

export async function localLogout() {
  const jar = await cookies();
  const token = jar.get(sessionName())?.value;
  if (token)
    await (
      await localDb()
    ).query("delete from local_auth.sessions where token_hash=$1", [
      sha256(token),
    ]);
  jar.delete(sessionName());
}

export async function localEnroll(user: LocalSession) {
  if (user.aal !== "aal1")
    throw new AppError("No hay un desafío pendiente.", 409);
  const db = await localDb();
  const secret = seal(new OTPAuth.Secret({ size: 20 }).base32);
  const [account] = await db.query(
    "update auth.users set pending_mfa=coalesce(pending_mfa,$2) where id=$1 and mfa_secret is null returning email,pending_mfa",
    [user.sub, secret],
  );
  if (!account) return { configured: true };
  const base32 = unseal(account.pending_mfa);
  return {
    configured: false,
    secret: base32,
    uri: totp(base32, account.email).toString(),
  };
}

export async function localVerify(user: LocalSession, code: string) {
  if (user.aal !== "aal1")
    throw new AppError("No hay un desafío pendiente.", 409);
  await rateLimit("mfa:" + user.sub, 8);
  const db = await localDb();
  const token = await db.transaction(async (tx: Query) => {
    const [account] = await tx.query(
      "select u.email,u.mfa_secret,u.pending_mfa,u.last_totp_step from auth.users u join local_auth.sessions s on s.user_id=u.id where s.token_hash=$1 and s.aal='aal1' and s.expires_at>now() for update of u,s",
      [sha256(user.token)],
    );
    const encrypted = account?.mfa_secret || account?.pending_mfa;
    if (!encrypted)
      throw new AppError("Primero configura el autenticador.", 422);
    const timestamp = Date.now();
    const offset = totp(unseal(encrypted), account.email).validate({
      token: code,
      timestamp,
      window: 1,
    });
    const step = Math.floor(timestamp / 30000) + (offset ?? 0);
    if (
      offset === null ||
      (account.last_totp_step !== null &&
        step <= Number(account.last_totp_step))
    ) {
      throw new AppError("Código incorrecto, vencido o ya utilizado.", 401);
    }
    await tx.query(
      "update auth.users set mfa_secret=$2,pending_mfa=null,last_totp_step=$3 where id=$1",
      [user.sub, encrypted, step],
    );
    await tx.query("delete from local_auth.sessions where token_hash=$1", [
      sha256(user.token),
    ]);
    return issue(tx, user.sub, "aal2");
  });
  await attach(token, ttl);
}

export async function localInvitation(email: string) {
  const id = randomUUID();
  const token = randomBytes(32).toString("base64url");
  const db = await localDb();
  const [account] = await db.query(
    "insert into auth.users(id,email,activation_hash,activation_expires) values($1,$2,$3,now()+interval '24 hours') on conflict(email) do update set activation_hash=excluded.activation_hash,activation_expires=excluded.activation_expires where auth.users.password_hash is null returning id",
    [id, email, sha256(token)],
  );
  if (!account) throw new AppError("La cuenta ya está activada.", 409);
  return { id: account.id as string, token };
}

export async function localActivate(token: string, password: string) {
  await rateLimit("activation:" + token, 10);
  const db = await localDb();
  const [account] = await db.query(
    "update auth.users u set password_hash=$2,activation_hash=null,activation_expires=null where u.activation_hash=$1 and u.activation_expires>now() and u.password_hash is null and exists(select 1 from cd.profiles p where p.id=u.id and p.active) returning u.id",
    [sha256(token), await hashPassword(password)],
  );
  if (!account)
    throw new AppError(
      "La invitación venció, ya fue usada o está pendiente de asignación.",
      422,
    );
}
