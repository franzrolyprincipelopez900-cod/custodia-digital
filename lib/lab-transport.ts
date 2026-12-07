import { connect } from "node:tls";
import { appOrigin } from "./app-origin";

export type TransportResult = {
  host: string;
  status: "verified" | "local" | "failed";
  checkedAt: string;
  protocol?: string;
  cipher?: string;
  issuer?: string;
  validTo?: string;
};

export async function checkTransport(): Promise<TransportResult> {
  const target = new URL(appOrigin());
  const host = target.hostname;
  const checkedAt = new Date().toISOString();
  if (target.protocol !== "https:") return { host, checkedAt, status: "local" };

  return new Promise((resolve) => {
    const failed = () => {
      clearTimeout(timer);
      socket.destroy();
      resolve({ host, checkedAt, status: "failed" });
    };
    const socket = connect({
      host,
      port: target.port ? Number(target.port) : 443,
      servername: host,
      rejectUnauthorized: true,
      minVersion: "TLSv1.2",
    });
    const timer = setTimeout(failed, 5000);
    socket.once("error", failed);
    socket.once("close", failed);
    socket.once("secureConnect", () => {
      clearTimeout(timer);
      const peer = socket.getPeerCertificate();
      const protocol = socket.getProtocol() ?? undefined;
      const cipher = socket.getCipher().standardName;
      const cn = peer.issuer?.CN;
      const issuer = Array.isArray(cn) ? cn.join(", ") : cn;
      const validTo = peer.valid_to;
      resolve({
        host,
        checkedAt,
        status: socket.authorized ? "verified" : "failed",
        protocol,
        cipher,
        issuer,
        validTo,
      });
      socket.end();
    });
  });
}
