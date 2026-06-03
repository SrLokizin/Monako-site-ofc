// public/js/config.js
export const CONFIG = {
  // Supabase
  SUPABASE_URL: import.meta.env.VITE_SUPABASE_URL || "https://rbiccznzeudfnjwjxnsw.supabase.co",
  SUPABASE_KEY:
    import.meta.env.VITE_SUPABASE_ANON_KEY ||
    "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJiaWNjem56ZXVkZm5qd2p4bnN3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzk2NDQ3NTgsImV4cCI6MjA5NTIyMDc1OH0.wVF9NuTp5_Vf6xyLN_0yXJVm0SzkoBTOl1wJcESovwE",
  SUPABASE_SERVICE_ROLE_KEY:
    import.meta.env.VITE_SUPABASE_SERVICE_ROLE_KEY ||
    "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InR6Z3pseGlzY3dib2Zzd2ttZXdrIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc3OTY0MDcyNSwiZXhwIjoyMDk1MjE2NzI1fQ.CErem4wwQtBEMbgTq2_jm-UwTAHSTSbuWwYmmsQBbs0",
  
    // APIs
  ASAAS_URL: "https://api.asaas.com/v3",
  ASAAS_KEY: import.meta.env.VITE_ASAAS_API_KEY,

  WHATSAPP_API_URL: "https://graph.instagram.com/v18.0",
  WHATSAPP_BUSINESS_ACCOUNT_ID: import.meta.env.VITE_WHATSAPP_BUSINESS_ACCOUNT_ID,

  RESEND_KEY: import.meta.env.VITE_RESEND_API_KEY,

  // App
  APP_URL: import.meta.env.VITE_APP_URL || "http://localhost:8081/",
  API_URL: import.meta.env.VITE_API_URL || "http://localhost:8081/",

  // Features
  FEATURES: {
    WHATSAPP: true,
    EMAILS: true,
    REPORTS: true,
    ANALYTICS: true,
  },

  // Pagination
  ITEMS_PER_PAGE: 20,
  MAX_CLIENTS: 500,

  // Timeouts
  REQUEST_TIMEOUT: 30000,

  // Status
  APPOINTMENT_STATUS: ["scheduled", "confirmed", "completed", "cancelled", "no_show"],
  PAYMENT_STATUS: ["pending", "paid", "partial", "refunded"],
  SUBSCRIPTION_STATUS: ["active", "past_due", "cancelled", "paused"],

  // Plans
  PLANS: {
    free: { name: "Plano Gratuito", price: 0, users: 1, clients: 100 },
    starter: { name: "Starter", price: 99, users: 3, clients: 500 },
    pro: { name: "Pro", price: 299, users: 10, clients: 2000 },
    business: { name: "Business", price: 799, users: 50, clients: 10000 },
  },
};

export default CONFIG;
