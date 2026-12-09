// Datos para conectarse a Supabase.
// Estas dos claves son PÚBLICAS por diseño (viajan al navegador de todos modos):
// lo que protege tus datos es el login + las reglas RLS de la base.
// La clave secreta (service_role / sb_secret) NUNCA va en el código.
export const SUPABASE_URL =
  process.env.NEXT_PUBLIC_SUPABASE_URL ?? "https://pneohjydtoiwqogacxtj.supabase.co";
export const SUPABASE_PUBLISHABLE_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "sb_publishable_86oxyxRuzPDkoU_jL9lhTw_f2wsjNDL";
