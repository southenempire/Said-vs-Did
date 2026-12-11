// The site's public URL. SITE_URL wins when set; otherwise Vercel's production domain,
// which becomes the custom domain automatically once one is added to the project.
const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
export const SITE_URL = process.env.SITE_URL ?? (host ? `https://${host}` : "https://said-vs-did-tau.vercel.app");
export const SITE_HOST = new URL(SITE_URL).host;
