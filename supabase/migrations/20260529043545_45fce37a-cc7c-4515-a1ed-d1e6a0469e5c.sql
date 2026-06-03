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

DROP TRIGGER IF EXISTS before_insert_organizations_set_created_by ON public.organizations;
CREATE TRIGGER before_insert_organizations_set_created_by
BEFORE INSERT ON public.organizations
FOR EACH ROW
EXECUTE FUNCTION public.set_organization_created_by();

CREATE OR REPLACE FUNCTION public.is_org_creator(_org_id uuid, _user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.organizations
    WHERE id = _org_id
      AND created_by = _user_id
  );
$$;

CREATE OR REPLACE FUNCTION public.organization_has_members(_org_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.organization_members
    WHERE organization_id = _org_id
  );
$$;

DROP POLICY IF EXISTS orgs_select_creator_before_membership ON public.organizations;
CREATE POLICY orgs_select_creator_before_membership
ON public.organizations
FOR SELECT
TO authenticated
USING (created_by = auth.uid());

DROP POLICY IF EXISTS members_insert_admin_or_self_owner ON public.organization_members;
CREATE POLICY members_insert_admin_or_self_owner
ON public.organization_members
FOR INSERT
TO authenticated
WITH CHECK (
  public.has_any_role(organization_id, auth.uid(), ARRAY['owner'::public.app_role, 'admin'::public.app_role])
  OR (
    user_id = auth.uid()
    AND role = 'owner'::public.app_role
    AND public.is_org_creator(organization_id, auth.uid())
    AND NOT public.organization_has_members(organization_id)
  )
);