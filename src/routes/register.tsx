import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  AuthShell,
  AuthField,
  AuthButton,
  AuthError,
  AuthSuccess,
} from "@/components/auth/AuthShell";

export const Route = createFileRoute("/register")({
  component: RegisterPage,
  head: () => ({ meta: [{ title: "Criar conta — Monako" }] }),
});

function RegisterPage() {
  const navigate = useNavigate();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);

    if (password.length < 8) {
      setError("A senha deve ter no mínimo 8 caracteres.");
      return;
    }

    setLoading(true);
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: `${window.location.origin}/dashboard`,
        data: { full_name: fullName },
      },
    });
    setLoading(false);

    if (error) {
      setError(error.message);
      return;
    }

    if (data.session) {
      navigate({ to: "/dashboard" });
    } else {
      setInfo("Enviamos um e-mail de confirmação. Verifique sua caixa de entrada.");
    }
  }

  return (
    <AuthShell
      eyebrow="Comece em 2 minutos"
      title="Crie sua conta Monako."
      subtitle="14 dias grátis. Sem cartão. Cancele quando quiser."
      footer={
        <div className="flex items-center justify-between">
          <span>Já tem uma conta?</span>
          <Link
            to="/login"
            search={{ redirect: "/dashboard" }}
            className="text-[#FF6D29] hover:underline"
          >
            Entrar
          </Link>
        </div>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        <AuthField
          label="Nome completo"
          name="fullName"
          value={fullName}
          onChange={setFullName}
          placeholder="Seu nome"
          autoComplete="name"
          required
          disabled={loading}
        />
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
          placeholder="Mínimo 8 caracteres"
          autoComplete="new-password"
          required
          disabled={loading}
        />
        <AuthError message={error} />
        <AuthSuccess message={info} />
        <AuthButton type="submit" loading={loading}>
          Criar conta →
        </AuthButton>
        <p className="text-[11px] text-white/35 leading-relaxed text-center">
          Ao continuar você concorda com os <span className="text-white/55">Termos</span> e a{" "}
          <span className="text-white/55">Política de Privacidade</span>.
        </p>
      </form>
    </AuthShell>
  );
}
