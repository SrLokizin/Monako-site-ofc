import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  AuthShell,
  AuthField,
  AuthButton,
  AuthError,
  AuthSuccess,
} from "@/components/auth/AuthShell";

export const Route = createFileRoute("/reset-password")({
  component: ResetPasswordPage,
  head: () => ({ meta: [{ title: "Nova senha — Monako" }] }),
});

function ResetPasswordPage() {
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  // Supabase puts the recovery token in the URL hash; the SDK auto-consumes it
  // and emits a PASSWORD_RECOVERY event. Until then, we render the form anyway.
  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") setReady(true);
    });
    setReady(true);
    return () => sub.subscription.unsubscribe();
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setOk(null);
    if (password.length < 8) return setError("Mínimo 8 caracteres.");
    if (password !== confirm) return setError("As senhas não coincidem.");
    setLoading(true);
    const { error } = await supabase.auth.updateUser({ password });
    setLoading(false);
    if (error) return setError(error.message);
    setOk("Senha atualizada. Redirecionando...");
    setTimeout(() => navigate({ to: "/dashboard" }), 1200);
  }

  return (
    <AuthShell
      eyebrow="Nova senha"
      title="Defina sua nova senha."
      subtitle="Use no mínimo 8 caracteres. Recomendamos uma frase memorável."
      footer={
        <Link
          to="/login"
          search={{ redirect: "/dashboard" }}
          className="hover:text-white transition"
        >
          ← Voltar ao login
        </Link>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        <AuthField
          label="Nova senha"
          type="password"
          name="password"
          value={password}
          onChange={setPassword}
          placeholder="••••••••"
          autoComplete="new-password"
          required
          disabled={loading || !ready}
        />
        <AuthField
          label="Confirme a nova senha"
          type="password"
          name="confirm"
          value={confirm}
          onChange={setConfirm}
          placeholder="••••••••"
          autoComplete="new-password"
          required
          disabled={loading || !ready}
        />
        <AuthError message={error} />
        <AuthSuccess message={ok} />
        <AuthButton type="submit" loading={loading} disabled={!ready}>
          Atualizar senha →
        </AuthButton>
      </form>
    </AuthShell>
  );
}
