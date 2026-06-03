-- ============================================================
-- UNITS
-- ============================================================
CREATE TABLE public.units (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  name text NOT NULL,
  address text,
  phone text,
  timezone text NOT NULL DEFAULT 'America/Sao_Paulo',
  is_primary boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_units_org ON public.units(organization_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.units TO authenticated;
GRANT ALL ON public.units TO service_role;

ALTER TABLE public.units ENABLE ROW LEVEL SECURITY;

CREATE POLICY units_select_member ON public.units FOR SELECT TO authenticated
  USING (public.is_org_member(organization_id, auth.uid()));
CREATE POLICY units_insert_admin ON public.units FOR INSERT TO authenticated
  WITH CHECK (public.has_any_role(organization_id, auth.uid(), ARRAY['owner','admin']::app_role[]));
CREATE POLICY units_update_admin ON public.units FOR UPDATE TO authenticated
  USING (public.has_any_role(organization_id, auth.uid(), ARRAY['owner','admin']::app_role[]));
CREATE POLICY units_delete_admin ON public.units FOR DELETE TO authenticated
  USING (public.has_any_role(organization_id, auth.uid(), ARRAY['owner','admin']::app_role[]));

CREATE TRIGGER units_touch BEFORE UPDATE ON public.units
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- ============================================================
-- SERVICES
-- ============================================================
CREATE TABLE public.services (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  unit_id uuid REFERENCES public.units(id) ON DELETE SET NULL,
  name text NOT NULL,
  description text,
  duration_minutes integer NOT NULL DEFAULT 60 CHECK (duration_minutes > 0 AND duration_minutes <= 1440),
  price_cents integer NOT NULL DEFAULT 0 CHECK (price_cents >= 0),
  color text NOT NULL DEFAULT '#FF6B35',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_services_org ON public.services(organization_id);
CREATE INDEX idx_services_unit ON public.services(unit_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.services TO authenticated;
GRANT ALL ON public.services TO service_role;

ALTER TABLE public.services ENABLE ROW LEVEL SECURITY;

CREATE POLICY services_select_member ON public.services FOR SELECT TO authenticated
  USING (public.is_org_member(organization_id, auth.uid()));
CREATE POLICY services_insert_admin ON public.services FOR INSERT TO authenticated
  WITH CHECK (public.has_any_role(organization_id, auth.uid(), ARRAY['owner','admin']::app_role[]));
CREATE POLICY services_update_admin ON public.services FOR UPDATE TO authenticated
  USING (public.has_any_role(organization_id, auth.uid(), ARRAY['owner','admin']::app_role[]));
CREATE POLICY services_delete_admin ON public.services FOR DELETE TO authenticated
  USING (public.has_any_role(organization_id, auth.uid(), ARRAY['owner','admin']::app_role[]));

CREATE TRIGGER services_touch BEFORE UPDATE ON public.services
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- ============================================================
-- EMPLOYEES
-- ============================================================
CREATE TABLE public.employees (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  unit_id uuid REFERENCES public.units(id) ON DELETE SET NULL,
  user_id uuid,
  name text NOT NULL,
  role_title text,
  email text,
  phone text,
  color text NOT NULL DEFAULT '#FF6B35',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_employees_org ON public.employees(organization_id);
CREATE INDEX idx_employees_unit ON public.employees(unit_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.employees TO authenticated;
GRANT ALL ON public.employees TO service_role;

ALTER TABLE public.employees ENABLE ROW LEVEL SECURITY;

CREATE POLICY employees_select_member ON public.employees FOR SELECT TO authenticated
  USING (public.is_org_member(organization_id, auth.uid()));
CREATE POLICY employees_insert_admin ON public.employees FOR INSERT TO authenticated
  WITH CHECK (public.has_any_role(organization_id, auth.uid(), ARRAY['owner','admin']::app_role[]));
CREATE POLICY employees_update_admin ON public.employees FOR UPDATE TO authenticated
  USING (public.has_any_role(organization_id, auth.uid(), ARRAY['owner','admin']::app_role[]));
CREATE POLICY employees_delete_admin ON public.employees FOR DELETE TO authenticated
  USING (public.has_any_role(organization_id, auth.uid(), ARRAY['owner','admin']::app_role[]));

CREATE TRIGGER employees_touch BEFORE UPDATE ON public.employees
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- ============================================================
-- WORKING HOURS (por unidade)
-- ============================================================
CREATE TABLE public.working_hours (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  unit_id uuid NOT NULL REFERENCES public.units(id) ON DELETE CASCADE,
  weekday smallint NOT NULL CHECK (weekday BETWEEN 0 AND 6),
  open_time time,
  close_time time,
  is_closed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (unit_id, weekday)
);
CREATE INDEX idx_working_hours_unit ON public.working_hours(unit_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.working_hours TO authenticated;
GRANT ALL ON public.working_hours TO service_role;

ALTER TABLE public.working_hours ENABLE ROW LEVEL SECURITY;

CREATE POLICY wh_select_member ON public.working_hours FOR SELECT TO authenticated
  USING (public.is_org_member(organization_id, auth.uid()));
CREATE POLICY wh_insert_admin ON public.working_hours FOR INSERT TO authenticated
  WITH CHECK (public.has_any_role(organization_id, auth.uid(), ARRAY['owner','admin']::app_role[]));
CREATE POLICY wh_update_admin ON public.working_hours FOR UPDATE TO authenticated
  USING (public.has_any_role(organization_id, auth.uid(), ARRAY['owner','admin']::app_role[]));
CREATE POLICY wh_delete_admin ON public.working_hours FOR DELETE TO authenticated
  USING (public.has_any_role(organization_id, auth.uid(), ARRAY['owner','admin']::app_role[]));

CREATE TRIGGER wh_touch BEFORE UPDATE ON public.working_hours
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- ============================================================
-- Unique slug on organizations (defensivo, caso não exista)
-- ============================================================
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'organizations_slug_key'
  ) THEN
    ALTER TABLE public.organizations ADD CONSTRAINT organizations_slug_key UNIQUE (slug);
  END IF;
END $$;