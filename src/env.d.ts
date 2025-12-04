interface ImportMetaEnv {
   readonly SUPABASE_URL: string;
   readonly SUPABASE_ANON_KEY: string;
   readonly SUPABASE_SERVICE_ROLE_KEY?: string; // Optional: untuk admin operations, server-only
   readonly SITE_URL?: string; // Optional: domain website (default: akan detect otomatis)
   readonly PUBLIC_SITE_URL?: string; // Optional: untuk client-side (default: akan detect otomatis)
   // Optional: untuk explicit client-side access (fallback ke non-PUBLIC_ vars)
   readonly PUBLIC_SUPABASE_URL?: string;
   readonly PUBLIC_SUPABASE_ANON_KEY?: string;
   // Gemini AI API Key (Optional - untuk fitur AI Chat)
   readonly GEMINI_API_KEY?: string;
   readonly GOOGLE_API_KEY?: string; // Alternative name untuk GEMINI_API_KEY
   // Cloudflare Turnstile (untuk anti-spam di AI Chat)
   readonly TURNSTILE_SITE_KEY?: string; // Public site key untuk frontend
   readonly PUBLIC_TURNSTILE_SITE_KEY?: string; // Alternative dengan PUBLIC_ prefix
   readonly TURNSTILE_SECRET_KEY?: string; // Secret key untuk backend verification
}

interface ImportMeta {
   readonly env: ImportMetaEnv;
}
