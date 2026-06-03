import { supabase } from "@/integrations/supabase/client";

/**
 * Onboarding state is derived from data presence (no extra column).
 * Step the user is on = first step that has no data yet.
 */
export type OnboardingState = {
  organization: {
    id: string;
    name: string;
    slug: string;
    industry: string | null;
    onboarding_completed: boolean;
  } | null;
  unitsCount: number;
  employeesCount: number;
  servicesCount: number;
  workingHoursCount: number;
  primaryUnitId: string | null;
};

export async function loadOnboardingState(userId: string): Promise<OnboardingState> {
  // 1. Find org the user owns/belongs to (take first)
  const { data: memberships } = await supabase
    .from("organization_members")
    .select("organization_id, role")
    .eq("user_id", userId)
    .limit(1);

  const orgId = memberships?.[0]?.organization_id;
  if (!orgId) {
    return {
      organization: null,
      unitsCount: 0,
      employeesCount: 0,
      servicesCount: 0,
      workingHoursCount: 0,
      primaryUnitId: null,
    };
  }

  const { data: org } = await supabase
    .from("organizations")
    .select("id,name,slug,industry,onboarding_completed")
    .eq("id", orgId)
    .single();

  const [units, employees, services, wh] = await Promise.all([
    supabase.from("units").select("id", { count: "exact" }).eq("organization_id", orgId).order("created_at", { ascending: true }),
    supabase.from("employees").select("id", { count: "exact", head: true }).eq("organization_id", orgId),
    supabase.from("services").select("id", { count: "exact", head: true }).eq("organization_id", orgId),
    supabase.from("working_hours").select("id", { count: "exact", head: true }).eq("organization_id", orgId),
  ]);

  return {
    organization: org ?? null,
    unitsCount: units.count ?? 0,
    employeesCount: employees.count ?? 0,
    servicesCount: services.count ?? 0,
    workingHoursCount: wh.count ?? 0,
    primaryUnitId: units.data?.[0]?.id ?? null,
  };
}

export function slugify(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

export const WEEKDAYS = [
  { idx: 1, short: "SEG", long: "Segunda" },
  { idx: 2, short: "TER", long: "Terça" },
  { idx: 3, short: "QUA", long: "Quarta" },
  { idx: 4, short: "QUI", long: "Quinta" },
  { idx: 5, short: "SEX", long: "Sexta" },
  { idx: 6, short: "SÁB", long: "Sábado" },
  { idx: 0, short: "DOM", long: "Domingo" },
];

export const INDUSTRIES = [
  "Salão de beleza",
  "Barbearia",
  "Estética",
  "Clínica",
  "SPA",
  "Outro",
];
