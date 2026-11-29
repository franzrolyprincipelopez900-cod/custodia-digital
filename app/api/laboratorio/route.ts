import { X509Certificate, verify, constants } from "node:crypto";
import fixture from "@/lib/lab-fixture.json";
import { actor, AppError, call, requiresMfa, type Profile } from "@/lib/server";
import { failure, json } from "@/lib/http";

export const runtime = "nodejs";
export async function GET() {
  try {
    const user = await actor();
    if (!user) throw new AppError("Inicia sesión para continuar.",401);
    const profile = await call<Profile|null>(user,"viewer");
    if (!profile || profile.role==="reader" || requiresMfa(profile)) {
      throw new AppError("Tu sesión no permite abrir el laboratorio.",403);
    }
    const root = new X509Certificate(Buffer.from(fixture.root,"base64"));
    const valid = new X509Certificate(Buffer.from(fixture.valid,"base64"));
    const expired = new X509Certificate(Buffer.from(fixture.expired,"base64"));
    const now = Date.now();
    const inTime = (certificate:X509Certificate) => certificate.validFromDate.getTime()<=now && now<=certificate.validToDate.getTime();
    const certificates = [["Certificado vigente",valid],["Certificado vencido",expired]].map(([name,cert])=>{
      const x = cert as X509Certificate;
      return {name,dateValid:inTime(x) && inTime(root),hostnameValid:!!x.checkHost(fixture.hostname,{ subject:"never" }),
        chainValid:root.ca && x.checkIssued(root) && x.verify(root.publicKey) && root.verify(root.publicKey),
        validFrom:x.validFromDate.toISOString(),validTo:x.validToDate.toISOString()};
    });
    const key = {key:valid.publicKey,padding:constants.RSA_PKCS1_PSS_PADDING,saltLength:32};
    const signature = Buffer.from(fixture.signature,"base64");
    return json({certificates,signedDocument:fixture.document,verifies:verify("sha256",Buffer.from(fixture.document),key,signature),
      alteredVerifies:verify("sha256",Buffer.from(fixture.document+" alterado"),key,signature)});
  } catch (error) { return failure(error); }
}

