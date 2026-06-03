import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  AuthShell,
  AuthField,
  AuthButton,
  AuthError,
  AuthSuccess,
} from "@/components/auth/AuthShell";

export const Route = createFileRoute("/forgot-password")({
  component: ForgotPasswordPage,
  head: () => ({ meta: [{ title: "Recuperar senha — Monako" }] }),
});

function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSent(null);
    setLoading(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setLoading(false);
    if (error) return setError(error.message);
    setSent("Se este e-mail estiver cadastrado, você receberá um link em instantes.");
  }

  return (
    <AuthShell
      eyebrow="Recuperação"
      title="Esqueceu sua senha?"
      subtitle="Enviaremos um link seguro para você criar uma nova."
      footer={
        <div className="flex items-center justify-between">
          <Link to="/login" search={{ redirect: "/dashboard" }} className="hover:text-white transition">
            ← Voltar ao login
          </Link>
        </div>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        <AuthField
          label="E-mail"
          type="email"
          name="email"
          value={email}
          onChange={setEmail}
          placeholder="voce@empresa.com"
          autoComplete="email"
          required
          disabled={loading}
        />
        <AuthError message={error} />
        <AuthSuccess message={sent} />
        <AuthButton type="submit" loading={loading}>
          Enviar link de recuperação →
        </AuthButton>
      </form>
    </AuthShell>
  );
}
