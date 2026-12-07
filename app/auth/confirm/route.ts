import { NextResponse } from "next/server";
import { origin, remoteClient, remoteMode } from "@/lib/server";

export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const token_hash = params.get("token_hash");
  const type = params.get("type");
  if (
    remoteMode() &&
    token_hash &&
    (type === "invite" || type === "recovery" || type === "email")
  ) {
    const { error } = await (
      await remoteClient()
    ).auth.verifyOtp({ token_hash, type });
    if (!error) return NextResponse.redirect(origin() + "/activar");
  }
  return NextResponse.redirect(origin() + "/?auth=failed");
}
