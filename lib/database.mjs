import { PGlite } from "@electric-sql/pglite";
import pg from "pg";
import { createHash } from "node:crypto";
import { mkdir, readFile, readdir } from "node:fs/promises";
import path from "node:path";

const { Pool } = pg;
export const projectDir = process.cwd();
export const privateDir = path.join(projectDir, ".data");
export const sha256 = (bytes) =>
  createHash("sha256").update(bytes).digest("hex");

function embeddedAdapter(db) {
  return {
    query: async (statement, args) => (await db.query(statement, args)).rows,
    exec: (statement) => db.exec(statement),
    transaction: (callback) =>
      db.transaction((tx) =>
        callback({
          query: async (statement, args) =>
            (await tx.query(statement, args)).rows,
          exec: (statement) => tx.exec(statement),
        }),
      ),
    close: () => db.close(),
  };
}

function postgresAdapter(connectionString) {
  const pool = new Pool({
    connectionString,
    max: 8,
    connectionTimeoutMillis: 5000,
    idleTimeoutMillis: 20000,
  });
  pool.on("error", (error) =>
    console.error("Conexión PostgreSQL", error.code ?? "pool_error"),
  );
  return {
    query: async (statement, args) => (await pool.query(statement, args)).rows,
    exec: (statement) => pool.query(statement),
    async transaction(callback) {
      const client = await pool.connect();
      try {
        await client.query("begin");
        const value = await callback({
          query: async (statement, args) =>
            (await client.query(statement, args)).rows,
          exec: (statement) => client.query(statement),
        });
        await client.query("commit");
        return value;
      } catch (error) {
        await client.query("rollback").catch(() => {});
        throw error;
      } finally {
        client.release();
      }
    },
    close: () => pool.end(),
  };
}

/** @param {{connectionString?: string, memory?: boolean, dataDir?: string}} [options] */
export async function openDatabase({
  connectionString,
  memory = false,
  dataDir = privateDir,
} = {}) {
  if (connectionString) return postgresAdapter(connectionString);
  if (!memory) await mkdir(dataDir, { recursive: true });
  return embeddedAdapter(
    memory ? new PGlite() : new PGlite(path.join(dataDir, "postgres-embebido")),
  );
}

export async function migrateDatabase(db, { embedded = false } = {}) {
  if (embedded) {
    await db.exec(
      "do $$ begin create role anon nologin; exception when duplicate_object then null; end $$;",
    );
    await db.exec(
      "do $$ begin create role authenticated nologin; exception when duplicate_object then null; end $$;",
    );
  }
  await db.exec(
    await readFile(path.join(projectDir, "scripts/local-auth.sql"), "utf8"),
  );
  await db.exec(
    "create table if not exists local_auth.migrations (name text primary key, sha256 text not null)",
  );
  const dir = path.join(projectDir, "supabase/migrations");
  const files = (await readdir(dir))
    .filter((file) => /^\d+.*\.sql$/.test(file))
    .sort();
  for (const name of files) {
    const content = await readFile(path.join(dir, name), "utf8");
    const digest = sha256(content);
    await db.transaction(async (tx) => {
      await tx.query("select pg_advisory_xact_lock(224560952)");
      const [previous] = await tx.query(
        "select sha256 from local_auth.migrations where name=$1",
        [name],
      );
      if (previous) {
        if (previous.sha256 !== digest)
          throw new Error("La migración aplicada cambió: " + name);
        return;
      }
      // Both engines accept multi-statement migration scripts outside a prepared query.
      const script = content
        .replace(/^\s*(?:--[^\n]*\n\s*)*begin\s*;/i, "")
        .replace(/commit\s*;\s*$/i, "");
      await tx.exec(script);
      await tx.query("insert into local_auth.migrations values($1,$2)", [
        name,
        digest,
      ]);
    });
  }
}

export async function userRpc(db, claims, operation, args) {
  return db.transaction(async (tx) => {
    await tx.query("set local role authenticated");
    await tx.query("select set_config('request.jwt.claims',$1,true)", [
      JSON.stringify(claims),
    ]);
    const [response] = await tx.query(
      "select public.custodia($1,$2::jsonb) as data",
      [operation, JSON.stringify(args)],
    );
    return response.data;
  });
}
