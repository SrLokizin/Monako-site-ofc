import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { OnboardingShell } from "@/components/onboarding/OnboardingShell";
import { AuthField, AuthButton, AuthError } from "@/components/auth/AuthShell";
import {
  loadOnboardingState,
  slugify,
  WEEKDAYS,
  INDUSTRIES,
  type OnboardingState,
} from "@/lib/onboarding";

export const Route = createFileRoute("/_authenticated/onboarding")({
  component: OnboardingPage,
  head: () => ({ meta: [{ title: "Configuração — Monako" }] }),
  beforeLoad: async () => {
    if (typeof window === "undefined") return;
    const { data } = await supabase.auth.getUser();
    if (!data.user) return; // _authenticated parent already redirects
    // If completed, skip the wizard.
    const { data: m } = await supabase
      .from("organization_members")
      .select("organization_id")
      .eq("user_id", data.user.id)
      .limit(1);
    const orgId = m?.[0]?.organization_id;
    if (!orgId) return;
    const { data: org } = await supabase
      .from("organizations")
      .select("onboarding_completed")
      .eq("id", orgId)
      .single();
    if (org?.onboarding_completed) {
      throw redirect({ to: "/dashboard" });
    }
  },
});

const TOTAL_STEPS = 6;
const STEP_NAMES = ["Organização", "Unidade", "Equipe", "Serviços", "Horários", "Revisão"];

function OnboardingPage() {
  const navigate = useNavigate();
  const [state, setState] = useState<OnboardingState | null>(null);
  const [step, setStep] = useState<number>(1);
  const [userId, setUserId] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const { data } = await supabase.auth.getUser();
      if (!data.user) return;
      setUserId(data.user.id);
      const s = await loadOnboardingState(data.user.id);
      setState(s);
      // Derive initial step from data presence.
      let initial = 1;
      if (s.organization) initial = 2;
      if (s.unitsCount > 0) initial = 3;
      if (s.employeesCount > 0) initial = 4;
      if (s.servicesCount > 0) initial = 5;
      if (s.workingHoursCount >= 7) initial = 6;
      setStep(initial);
    })();
  }, []);

  const refresh = async () => {
    if (!userId) return;
    const s = await loadOnboardingState(userId);
    setState(s);
    return s;
  };

  if (!state || !userId) {
    return (
      <OnboardingShell
        step={1}
        totalSteps={TOTAL_STEPS}
        stepName="Carregando"
        title="Preparando sua operação…"
      >
        <div className="h-32" />
      </OnboardingShell>
    );
  }

  const stepName = STEP_NAMES[step - 1];

  return (
    <>
      {step === 1 && (
        <Step1Organization
          step={step}
          stepName={stepName}
          userId={userId}
          state={state}
          onDone={async () => {
            await refresh();
            setStep(2);
          }}
        />
      )}
      {step === 2 && (
        <Step2Unit
          step={step}
          stepName={stepName}
          state={state}
          onBack={() => setStep(1)}
          onDone={async () => {
            await refresh();
            setStep(3);
          }}
        />
      )}
      {step === 3 && (
        <Step3Team
          step={step}
          stepName={stepName}
          state={state}
          onBack={() => setStep(2)}
          onDone={async () => {
            await refresh();
            setStep(4);
          }}
        />
      )}
      {step === 4 && (
        <Step4Services
          step={step}
          stepName={stepName}
          state={state}
          onBack={() => setStep(3)}
          onDone={async () => {
            await refresh();
            setStep(5);
          }}
        />
      )}
      {step === 5 && (
        <Step5Hours
          step={step}
          stepName={stepName}
          state={state}
          onBack={() => setStep(4)}
          onDone={async () => {
            await refresh();
            setStep(6);
          }}
        />
      )}
      {step === 6 && (
        <Step6Review
          step={step}
          stepName={stepName}
          state={state}
          onBack={() => setStep(5)}
          onDone={async () => {
            if (!state.organization) return;
            await supabase
              .from("organizations")
              .update({ onboarding_completed: true })
              .eq("id", state.organization.id);
            navigate({ to: "/dashboard" });
          }}
        />
      )}
    </>
  );
}

// =================== STEP 1: ORGANIZATION ===================
function Step1Organization({
  step,
  stepName,
  userId,
  state,
  onDone,
}: {
  step: number;
  stepName: string;
  userId: string;
  state: OnboardingState;
  onDone: () => void | Promise<void>;
}) {
  const [name, setName] = useState(state.organization?.name ?? "");
  const [industry, setIndustry] = useState(state.organization?.industry ?? INDUSTRIES[0]);
  const slug = useMemo(() => slugify(name), [name]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (name.trim().length < 2) {
      setError("Nome muito curto.");
      return;
    }
    setLoading(true);
    if (state.organization) {
      const { error: upErr } = await supabase
        .from("organizations")
        .update({ name: name.trim(), industry, slug })
        .eq("id", state.organization.id);
      setLoading(false);
      if (upErr) {
        setError(
          upErr.message.includes("organizations_slug_key")
            ? "Esse nome já está em uso. Tente uma variação."
            : upErr.message,
        );
        return;
      }
      await onDone();
      return;
    }
    // INSERT org with a client-generated id, then add the first owner membership.
    // Avoid chaining `.select()` here: on first creation the membership row does
    // not exist yet, so returning the row can trip the org SELECT policy.
    const organizationId = crypto.randomUUID();
    const { error: insErr } = await supabase.from("organizations").insert({
      id: organizationId,
      name: name.trim(),
      slug,
      industry,
      created_by: userId,
    });
    if (insErr) {
      setLoading(false);
      setError(
        insErr?.message.includes("organizations_slug_key")
          ? "Esse nome já está em uso. Tente uma variação."
          : insErr.message,
      );
      return;
    }
    const { error: memErr } = await supabase.from("organization_members").insert({
      organization_id: organizationId,
      user_id: userId,
      role: "owner",
    });
    setLoading(false);
    if (memErr) {
      setError(memErr.message);
      return;
    }
    await onDone();
  }

  return (
    <OnboardingShell
      step={step}
      totalSteps={TOTAL_STEPS}
      stepName={stepName}
      title="Como vamos chamar sua marca?"
      subtitle="O nome aparece para sua equipe, seus clientes e no link público de agendamento."
    >
      <form onSubmit={submit} className="space-y-5">
        <AuthField
          label="Nome da organização"
          name="org_name"
          value={name}
          onChange={setName}
          placeholder="Ex: Studio Lumière"
          required
          disabled={loading}
        />
        {slug && (
          <div className="text-[11px] uppercase tracking-[0.22em] text-white/40">
            Link público: <span className="text-[#FF6D29]/90">monako.app/{slug}</span>
          </div>
        )}
        <div>
          <span className="block text-[11px] uppercase tracking-[0.22em] text-white/45 mb-2">
            Segmento
          </span>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
            {INDUSTRIES.map((ind) => (
              <button
                key={ind}
                type="button"
                onClick={() => setIndustry(ind)}
                className={`h-11 rounded-xl border text-[13px] transition ${
                  industry === ind
                    ? "border-[#FF6D29]/60 bg-[#FF6D29]/10 text-white"
                    : "border-white/10 bg-white/[0.02] text-white/60 hover:bg-white/[0.05]"
                }`}
              >
                {ind}
              </button>
            ))}
          </div>
        </div>
        <AuthError message={error} />
        <AuthButton type="submit" loading={loading}>
          Continuar →
        </AuthButton>
      </form>
    </OnboardingShell>
  );
}

// =================== STEP 2: UNIT ===================
function Step2Unit({
  step,
  stepName,
  state,
  onBack,
  onDone,
}: {
  step: number;
  stepName: string;
  state: OnboardingState;
  onBack: () => void;
  onDone: () => void | Promise<void>;
}) {
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Pre-fill from existing primary unit if present
  useEffect(() => {
    (async () => {
      if (!state.primaryUnitId) return;
      const { data } = await supabase
        .from("units")
        .select("name,address,phone")
        .eq("id", state.primaryUnitId)
        .single();
      if (data) {
        setName(data.name ?? "");
        setAddress(data.address ?? "");
        setPhone(data.phone ?? "");
      }
    })();
  }, [state.primaryUnitId]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!state.organization) return;
    if (name.trim().length < 2) {
      setError("Nome muito curto.");
      return;
    }
    setLoading(true);
    if (state.primaryUnitId) {
      const { error: upErr } = await supabase
        .from("units")
        .update({ name: name.trim(), address: address.trim() || null, phone: phone.trim() || null })
        .eq("id", state.primaryUnitId);
      setLoading(false);
      if (upErr) {
        setError(upErr.message);
        return;
      }
      await onDone();
      return;
    }
    const { error: insErr } = await supabase.from("units").insert({
      organization_id: state.organization.id,
      name: name.trim(),
      address: address.trim() || null,
      phone: phone.trim() || null,
      is_primary: true,
    });
    setLoading(false);
    if (insErr) {
      setError(insErr.message);
      return;
    }
    await onDone();
  }

  return (
    <OnboardingShell
      step={step}
      totalSteps={TOTAL_STEPS}
      stepName={stepName}
      title="Onde você atende?"
      subtitle="Cadastre sua primeira unidade. Você pode adicionar mais unidades depois, com horários e equipes próprias."
    >
      <form onSubmit={submit} className="space-y-5">
        <AuthField
          label="Nome da unidade"
          name="unit_name"
          value={name}
          onChange={setName}
          placeholder="Ex: Matriz — Jardins"
          required
          disabled={loading}
        />
        <AuthField
          label="Endereço"
          name="address"
          value={address}
          onChange={setAddress}
          placeholder="Rua, número, bairro, cidade"
          disabled={loading}
        />
        <AuthField
          label="Telefone"
          name="phone"
          value={phone}
          onChange={setPhone}
          placeholder="(11) 99999-0000"
          disabled={loading}
        />
        <AuthError message={error} />
        <div className="flex gap-3">
          <button
            type="button"
            onClick={onBack}
            className="h-12 px-6 rounded-xl border border-white/10 bg-white/[0.02] text-[14px] text-white/70 hover:bg-white/[0.05] transition"
          >
            ← Voltar
          </button>
          <div className="flex-1">
            <AuthButton type="submit" loading={loading}>
              Continuar →
            </AuthButton>
          </div>
        </div>
      </form>
    </OnboardingShell>
  );
}

// =================== STEP 3: TEAM ===================
type DraftEmployee = { name: string; role: string };

function Step3Team({
  step,
  stepName,
  state,
  onBack,
  onDone,
}: {
  step: number;
  stepName: string;
  state: OnboardingState;
  onBack: () => void;
  onDone: () => void | Promise<void>;
}) {
  const [employees, setEmployees] = useState<DraftEmployee[]>([{ name: "", role: "" }]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      if (!state.organization || state.employeesCount === 0) return;
      const { data } = await supabase
        .from("employees")
        .select("name,role_title")
        .eq("organization_id", state.organization.id)
        .order("created_at", { ascending: true });
      if (data && data.length > 0) {
        setEmployees(data.map((e) => ({ name: e.name, role: e.role_title ?? "" })));
      }
    })();
  }, [state.organization, state.employeesCount]);

  const update = (i: number, field: keyof DraftEmployee, value: string) => {
    setEmployees((arr) => arr.map((e, idx) => (idx === i ? { ...e, [field]: value } : e)));
  };
  const add = () => setEmployees((arr) => [...arr, { name: "", role: "" }]);
  const remove = (i: number) =>
    setEmployees((arr) => (arr.length > 1 ? arr.filter((_, idx) => idx !== i) : arr));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!state.organization || !state.primaryUnitId) {
      setError("Unidade ausente. Volte e cadastre a unidade primeiro.");
      return;
    }
    const valid = employees
      .map((e) => ({ name: e.name.trim(), role: e.role.trim() }))
      .filter((e) => e.name.length >= 2);
    if (valid.length === 0) {
      setError("Cadastre ao menos um funcionário.");
      return;
    }
    setLoading(true);
    // Replace strategy: wipe and re-insert (idempotent for re-runs)
    await supabase.from("employees").delete().eq("organization_id", state.organization.id);
    const { error: insErr } = await supabase.from("employees").insert(
      valid.map((e) => ({
        organization_id: state.organization!.id,
        unit_id: state.primaryUnitId,
        name: e.name,
        role_title: e.role || null,
      })),
    );
    setLoading(false);
    if (insErr) {
      setError(insErr.message);
      return;
    }
    await onDone();
  }

  return (
    <OnboardingShell
      step={step}
      totalSteps={TOTAL_STEPS}
      stepName={stepName}
      title="Quem trabalha com você?"
      subtitle="Cadastre os profissionais que atendem na sua unidade. Convites por e-mail para criarem conta podem ser enviados depois."
    >
      <form onSubmit={submit} className="space-y-5">
        <div className="space-y-3">
          {employees.map((emp, i) => (
            <div
              key={i}
              className="flex gap-3 items-end rounded-xl border border-white/[0.06] bg-white/[0.015] p-3"
            >
              <div className="flex-1">
                <AuthField
                  label={i === 0 ? "Nome" : ""}
                  name={`emp_name_${i}`}
                  value={emp.name}
                  onChange={(v) => update(i, "name", v)}
                  placeholder="Ex: Júlia Andrade"
                  disabled={loading}
                />
              </div>
              <div className="flex-1">
                <AuthField
                  label={i === 0 ? "Cargo / função" : ""}
                  name={`emp_role_${i}`}
                  value={emp.role}
                  onChange={(v) => update(i, "role", v)}
                  placeholder="Ex: Cabeleireira"
                  disabled={loading}
                />
              </div>
              <button
                type="button"
                onClick={() => remove(i)}
                disabled={employees.length === 1 || loading}
                className="h-12 w-12 shrink-0 rounded-xl border border-white/10 text-white/40 hover:text-red-400 hover:border-red-400/40 transition disabled:opacity-30"
                aria-label="Remover"
              >
                ×
              </button>
            </div>
          ))}
        </div>
        <button
          type="button"
          onClick={add}
          disabled={loading}
          className="w-full h-11 rounded-xl border border-dashed border-white/15 text-[13px] text-white/55 hover:text-white hover:border-[#FF6D29]/40 transition"
        >
          + Adicionar mais um
        </button>
        <AuthError message={error} />
        <div className="flex gap-3">
          <button
            type="button"
            onClick={onBack}
            className="h-12 px-6 rounded-xl border border-white/10 bg-white/2 text-[14px] text-white/70 hover:bg-white/[0.05] transition"
          >
            ← Voltar
          </button>
          <div className="flex-1">
            <AuthButton type="submit" loading={loading}>
              Continuar →
            </AuthButton>
          </div>
        </div>
      </form>
    </OnboardingShell>
  );
}

// =================== STEP 4: SERVICES ===================
type DraftService = { name: string; duration: string; price: string };

function Step4Services({
  step,
  stepName,
  state,
  onBack,
  onDone,
}: {
  step: number;
  stepName: string;
  state: OnboardingState;
  onBack: () => void;
  onDone: () => void | Promise<void>;
}) {
  const [services, setServices] = useState<DraftService[]>([
    { name: "", duration: "60", price: "" },
  ]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      if (!state.organization || state.servicesCount === 0) return;
      const { data } = await supabase
        .from("services")
        .select("name,duration_minutes,price_cents")
        .eq("organization_id", state.organization.id)
        .order("created_at", { ascending: true });
      if (data && data.length > 0) {
        setServices(
          data.map((s) => ({
            name: s.name,
            duration: String(s.duration_minutes),
            price: (s.price_cents / 100).toFixed(2).replace(".", ","),
          })),
        );
      }
    })();
  }, [state.organization, state.servicesCount]);

  const update = (i: number, field: keyof DraftService, value: string) =>
    setServices((arr) => arr.map((s, idx) => (idx === i ? { ...s, [field]: value } : s)));
  const add = () => setServices((arr) => [...arr, { name: "", duration: "60", price: "" }]);
  const remove = (i: number) =>
    setServices((arr) => (arr.length > 1 ? arr.filter((_, idx) => idx !== i) : arr));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!state.organization || !state.primaryUnitId) return;
    const valid = services
      .map((s) => ({
        name: s.name.trim(),
        duration: parseInt(s.duration, 10),
        price: Math.round(parseFloat(s.price.replace(",", ".")) * 100),
      }))
      .filter((s) => s.name.length >= 2 && s.duration > 0 && !isNaN(s.price));
    if (valid.length === 0) {
      setError("Cadastre ao menos um serviço válido (nome, duração e preço).");
      return;
    }
    setLoading(true);
    await supabase.from("services").delete().eq("organization_id", state.organization.id);
    const { error: insErr } = await supabase.from("services").insert(
      valid.map((s) => ({
        organization_id: state.organization!.id,
        unit_id: state.primaryUnitId,
        name: s.name,
        duration_minutes: s.duration,
        price_cents: s.price,
      })),
    );
    setLoading(false);
    if (insErr) {
      setError(insErr.message);
      return;
    }
    await onDone();
  }

  return (
    <OnboardingShell
      step={step}
      totalSteps={TOTAL_STEPS}
      stepName={stepName}
      title="O que você oferece?"
      subtitle="Cadastre os serviços principais. Você refina catálogo, pacotes e variações depois, no painel."
    >
      <form onSubmit={submit} className="space-y-5">
        <div className="space-y-3">
          {services.map((s, i) => (
            <div
              key={i}
              className="grid grid-cols-[2fr_1fr_1fr_auto] gap-3 items-end rounded-xl border border-white/[0.06] bg-white/[0.015] p-3"
            >
              <AuthField
                label={i === 0 ? "Serviço" : ""}
                name={`svc_name_${i}`}
                value={s.name}
                onChange={(v) => update(i, "name", v)}
                placeholder="Ex: Corte feminino"
                disabled={loading}
              />
              <AuthField
                label={i === 0 ? "Duração (min)" : ""}
                name={`svc_dur_${i}`}
                value={s.duration}
                onChange={(v) => update(i, "duration", v.replace(/[^0-9]/g, ""))}
                placeholder="60"
                disabled={loading}
              />
              <AuthField
                label={i === 0 ? "Preço (R$)" : ""}
                name={`svc_price_${i}`}
                value={s.price}
                onChange={(v) => update(i, "price", v)}
                placeholder="120,00"
                disabled={loading}
              />
              <button
                type="button"
                onClick={() => remove(i)}
                disabled={services.length === 1 || loading}
                className="h-12 w-12 shrink-0 rounded-xl border border-white/10 text-white/40 hover:text-red-400 hover:border-red-400/40 transition disabled:opacity-30"
                aria-label="Remover"
              >
                ×
              </button>
            </div>
          ))}
        </div>
        <button
          type="button"
          onClick={add}
          disabled={loading}
          className="w-full h-11 rounded-xl border border-dashed border-white/15 text-[13px] text-white/55 hover:text-white hover:border-[#FF6D29]/40 transition"
        >
          + Adicionar serviço
        </button>
        <AuthError message={error} />
        <div className="flex gap-3">
          <button
            type="button"
            onClick={onBack}
            className="h-12 px-6 rounded-xl border border-white/10 bg-white/[0.02] text-[14px] text-white/70 hover:bg-white/[0.05] transition"
          >
            ← Voltar
          </button>
          <div className="flex-1">
            <AuthButton type="submit" loading={loading}>
              Continuar →
            </AuthButton>
          </div>
        </div>
      </form>
    </OnboardingShell>
  );
}

// =================== STEP 5: WORKING HOURS ===================
type HoursRow = { weekday: number; open: string; close: string; closed: boolean };

const DEFAULT_HOURS: HoursRow[] = WEEKDAYS.map((d) => ({
  weekday: d.idx,
  open: "09:00",
  close: "19:00",
  closed: d.idx === 0, // domingo fechado por padrão
}));

function Step5Hours({
  step,
  stepName,
  state,
  onBack,
  onDone,
}: {
  step: number;
  stepName: string;
  state: OnboardingState;
  onBack: () => void;
  onDone: () => void | Promise<void>;
}) {
  const [rows, setRows] = useState<HoursRow[]>(DEFAULT_HOURS);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      if (!state.primaryUnitId || state.workingHoursCount === 0) return;
      const { data } = await supabase
        .from("working_hours")
        .select("weekday,open_time,close_time,is_closed")
        .eq("unit_id", state.primaryUnitId);
      if (data && data.length > 0) {
        setRows(
          WEEKDAYS.map((d) => {
            const found = data.find((r) => r.weekday === d.idx);
            return {
              weekday: d.idx,
              open: found?.open_time?.slice(0, 5) ?? "09:00",
              close: found?.close_time?.slice(0, 5) ?? "19:00",
              closed: found?.is_closed ?? d.idx === 0,
            };
          }),
        );
      }
    })();
  }, [state.primaryUnitId, state.workingHoursCount]);

  const updateRow = (idx: number, patch: Partial<HoursRow>) =>
    setRows((arr) => arr.map((r, i) => (i === idx ? { ...r, ...patch } : r)));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!state.organization || !state.primaryUnitId) return;
    setLoading(true);
    await supabase.from("working_hours").delete().eq("unit_id", state.primaryUnitId);
    const { error: insErr } = await supabase.from("working_hours").insert(
      rows.map((r) => ({
        organization_id: state.organization!.id,
        unit_id: state.primaryUnitId!,
        weekday: r.weekday,
        open_time: r.closed ? null : r.open,
        close_time: r.closed ? null : r.close,
        is_closed: r.closed,
      })),
    );
    setLoading(false);
    if (insErr) {
      setError(insErr.message);
      return;
    }
    await onDone();
  }

  return (
    <OnboardingShell
      step={step}
      totalSteps={TOTAL_STEPS}
      stepName={stepName}
      title="Quando vocês atendem?"
      subtitle="Horários padrão da unidade. Eles determinam quando o link público aceita reservas. Refine intervalos e bloqueios depois."
    >
      <form onSubmit={submit} className="space-y-3">
        {rows.map((row, idx) => {
          const d = WEEKDAYS.find((w) => w.idx === row.weekday)!;
          return (
            <div
              key={row.weekday}
              className={`grid grid-cols-[80px_1fr_1fr_auto] gap-3 items-center rounded-xl border border-white/[0.06] p-3 transition ${
                row.closed ? "bg-white/[0.01] opacity-60" : "bg-white/[0.02]"
              }`}
            >
              <div className="text-[12px] uppercase tracking-[0.22em] text-white/70">{d.short}</div>
              <input
                type="time"
                disabled={row.closed || loading}
                value={row.open}
                onChange={(e) => updateRow(idx, { open: e.target.value })}
                className="h-11 rounded-lg bg-white/[0.025] border border-white/[0.08] px-3 text-[14px] text-white outline-none focus:border-[#FF6D29]/60 disabled:opacity-40"
              />
              <input
                type="time"
                disabled={row.closed || loading}
                value={row.close}
                onChange={(e) => updateRow(idx, { close: e.target.value })}
                className="h-11 rounded-lg bg-white/[0.025] border border-white/[0.08] px-3 text-[14px] text-white outline-none focus:border-[#FF6D29]/60 disabled:opacity-40"
              />
              <button
                type="button"
                onClick={() => updateRow(idx, { closed: !row.closed })}
                disabled={loading}
                className={`h-11 px-4 rounded-lg text-[11px] uppercase tracking-[0.18em] transition ${
                  row.closed
                    ? "border border-white/10 text-white/50 hover:text-white"
                    : "border border-[#FF6D29]/30 text-[#FF6D29] hover:bg-[#FF6D29]/10"
                }`}
              >
                {row.closed ? "Fechado" : "Aberto"}
              </button>
            </div>
          );
        })}
        <AuthError message={error} />
        <div className="flex gap-3 pt-2">
          <button
            type="button"
            onClick={onBack}
            className="h-12 px-6 rounded-xl border border-white/10 bg-white/[0.02] text-[14px] text-white/70 hover:bg-white/[0.05] transition"
          >
            ← Voltar
          </button>
          <div className="flex-1">
            <AuthButton type="submit" loading={loading}>
              Continuar →
            </AuthButton>
          </div>
        </div>
      </form>
    </OnboardingShell>
  );
}

// =================== STEP 6: REVIEW ===================
function Step6Review({
  step,
  stepName,
  state,
  onBack,
  onDone,
}: {
  step: number;
  stepName: string;
  state: OnboardingState;
  onBack: () => void;
  onDone: () => void | Promise<void>;
}) {
  const [loading, setLoading] = useState(false);

  async function finish() {
    setLoading(true);
    await onDone();
    setLoading(false);
  }

  return (
    <OnboardingShell
      step={step}
      totalSteps={TOTAL_STEPS}
      stepName={stepName}
      title="Pronto para inaugurar."
      subtitle="Você já pode receber reservas, gerenciar agenda e equipe. Tudo pode ser editado a qualquer momento no painel."
    >
      <div className="space-y-4">
        <ReviewCard
          label="Organização"
          value={state.organization?.name ?? "—"}
          hint={state.organization?.industry ?? undefined}
        />
        <ReviewCard
          label="Unidade"
          value={`${state.unitsCount} cadastrada${state.unitsCount === 1 ? "" : "s"}`}
        />
        <ReviewCard
          label="Equipe"
          value={`${state.employeesCount} pessoa${state.employeesCount === 1 ? "" : "s"}`}
        />
        <ReviewCard
          label="Catálogo"
          value={`${state.servicesCount} serviço${state.servicesCount === 1 ? "" : "s"}`}
        />
        <ReviewCard label="Horários" value={`${state.workingHoursCount} dias configurados`} />

        <div className="flex gap-3 pt-4">
          <button
            type="button"
            onClick={onBack}
            disabled={loading}
            className="h-12 px-6 rounded-xl border border-white/10 bg-white/[0.02] text-[14px] text-white/70 hover:bg-white/[0.05] transition"
          >
            ← Voltar
          </button>
          <div className="flex-1">
            <AuthButton onClick={finish} loading={loading}>
              Entrar no painel →
            </AuthButton>
          </div>
        </div>
      </div>
    </OnboardingShell>
  );
}

function ReviewCard({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="flex items-center justify-between rounded-xl border border-white/[0.06] bg-white/[0.02] px-5 py-4">
      <div>
        <div className="text-[10px] uppercase tracking-[0.28em] text-white/40">{label}</div>
        <div className="mt-1 text-[15px] text-white">{value}</div>
      </div>
      {hint ? <div className="text-[12px] text-white/40">{hint}</div> : null}
    </div>
  );
}
