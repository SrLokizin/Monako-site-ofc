
-- 1) Trigger to force created_by = auth.uid() on insert
CREATE OR REPLACE FUNCTION public.set_organization_created_by()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Não autenticado';
  END IF;
  NEW.created_by := auth.uid();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_set_organization_created_by ON public.organizations;
CREATE TRIGGER trg_set_organization_created_by
BEFORE INSERT ON public.organizations
FOR EACH ROW EXECUTE FUNCTION public.set_organization_created_by();

-- 2) Relax INSERT policy: any authenticated user can insert; trigger guarantees created_by
DROP POLICY IF EXISTS orgs_insert_self ON public.organizations;
CREATE POLICY orgs_insert_self ON public.organizations
FOR INSERT TO authenticated
WITH CHECK (auth.uid() IS NOT NULL);

-- 3) Fix members insert policy (existing NOT EXISTS subquery is broken / always false)
DROP POLICY IF EXISTS members_insert_admin_or_self_owner ON public.organization_members;
CREATE POLICY members_insert_admin_or_self_owner ON public.organization_members
FOR INSERT TO authenticated
WITH CHECK (
  has_any_role(organization_id, auth.uid(), ARRAY['owner'::app_role, 'admin'::app_role])
  OR (
    user_id = auth.uid()
    AND role = 'owner'::app_role
    AND NOT EXISTS (
      SELECT 1 FROM public.organization_members om
      WHERE om.organization_id = organization_members.organization_id
    )
  )
);
