import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { actor, call, requiresMfa, type Profile } from "./server";

export const requireSession = cache(async () => {
  const user = await actor();
  if (!user) redirect("/");
  const profile = await call<Profile | null>(user, "viewer");
  if (!profile) redirect("/");
  if (requiresMfa(profile)) redirect("/mfa");
  return { user, profile };
});
