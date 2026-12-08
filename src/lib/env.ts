export const env = {
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
  supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
  vapidPublicKey: process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "",
  mapStyleUrl: process.env.NEXT_PUBLIC_MAP_STYLE_URL || "https://tiles.openfreemap.org/styles/liberty",
  googleAuth: process.env.NEXT_PUBLIC_GOOGLE_AUTH_ENABLED === "true",
  demoBanner: process.env.NEXT_PUBLIC_RAKSHA_DEMO === "true",
};
export const backendConfigured = () => env.supabaseUrl !== "" && env.supabaseAnonKey !== "";
