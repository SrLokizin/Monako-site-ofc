import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AuthShell, AuthField, AuthButton, AuthError } from "@/components/auth/AuthShell";

export const Route = createFileRoute("/login")({
  component: LoginPage,
  validateSearch: (s: Record<string, unknown>) => ({
    redirect: (s.redirect as string) || "/dashboard",
  }),
  head: () => ({ meta: [{ title: "Entrar — Monako" }] }),
});

function LoginPage() {
  const { redirect } = Route.useSearch();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setLoading(false);
    if (error) {
      setError(
        error.message === "Invalid login credentials" ? "Credenciais inválidas." : error.message,
      );
      return;
    }
    navigate({ to: redirect });
  }

  return (
    <AuthShell
      eyebrow="Acesso"
      title="Bem-vindo de volta."
      subtitle="Entre na sua operação Monako."
      footer={
        <div className="flex items-center justify-between">
          <Link to="/forgot-password" className="hover:text-white transition">
            Esqueci minha senha
          </Link>
          <Link to="/register" className="text-[#FF6D29] hover:underline">
            Criar conta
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
        <AuthField
          label="Senha"
          type="password"
          name="password"
          value={password}
          onChange={setPassword}
          placeholder="••••••••"
          autoComplete="current-password"
          required
          disabled={loading}
        />
        <AuthError message={error} />
        <AuthButton type="submit" loading={loading}>
          Entrar →
        </AuthButton>
      </form>
    </AuthShell>
  );
}
