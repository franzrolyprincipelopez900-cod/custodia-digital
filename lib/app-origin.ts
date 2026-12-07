export function appOrigin() {
  const deployment =
    process.env.VERCEL_ENV === "production"
      ? process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL
      : process.env.VERCEL_URL;
  return new URL(
    process.env.APP_URL ||
      (deployment ? "https://" + deployment : "http://127.0.0.1:3000"),
  ).origin;
}
