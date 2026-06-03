import { createFileRoute, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/dashboard")({
  component: Dashboard,
  head: () => ({
    meta: [
      { title: "Monako — Dashboard" },
      {
        name: "description",
        content: "Painel completo Monako: agenda, clientes, equipe e financeiro.",
      },
    ],
  }),
});

function Dashboard() {
  // Phase 3 will replace this iframe with a native React shell.
  return (
    <iframe
      src="/monako-dashboard.html"
      title="Monako Dashboard"
      style={{
        position: "fixed",
        inset: 0,
        width: "100vw",
        height: "100vh",
        border: 0,
        display: "block",
      }}
    />
  );
}
