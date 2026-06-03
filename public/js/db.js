// public/js/db.js
import { createClient } from '@supabase/supabase-js';
import CONFIG from './config.js';
import { logger } from './logger.js';

export const supabase = createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_KEY, {
  auth: { persistSession: true },
  realtime: { params: { eventsPerSecond: 100 } },
});

// Helper: Get current user
export async function getCurrentUser() {
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error) {
    logger.error('getCurrentUser', error);
    throw error;
  }
  return user;
}

// Helper: Get organization ID from profile
export async function getOrganizationId() {
  try {
    const user = await getCurrentUser();
    if (!user) throw new Error('Not authenticated');

    const { data: profile, error } = await supabase
      .from('profiles')
      .select('organization_id')
      .eq('id', user.id)
      .single();

    if (error) throw error;
    if (!profile?.organization_id) throw new Error('User has no organization');

    return profile.organization_id;
  } catch (error) {
    logger.error('getOrganizationId', error);
    throw error;
  }
}

// Helper: Get current profile
export async function getCurrentProfile() {
  try {
    const user = await getCurrentUser();
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .single();

    if (error) throw error;
    return data;
  } catch (error) {
    logger.error('getCurrentProfile', error);
    throw error;
  }
}

// Helper: With org filter
export async function withOrgId(query) {
  try {
    const orgId = await getOrganizationId();
    return query.eq('organization_id', orgId);
  } catch (error) {
    logger.error('withOrgId', error);
    throw error;
  }
}

// Helper: Handle query errors
export function handleQueryError(error, context) {
  logger.error(`Database error in ${context}`, error);

  if (error.code === 'PGRST116') {
    throw new Error('Acesso negado. Você não tem permissão para esta operação.');
  }

  if (error.message?.includes('violates unique')) {
    throw new Error('Este registro já existe.');
  }

  if (error.message?.includes('violates foreign key')) {
    throw new Error('Erro: Registro relacionado não encontrado.');
  }

  if (error.message?.includes('No rows found')) {
    throw new Error('Registro não encontrado.');
  }

  throw error;
}

// Helper: Check organization access
export async function hasOrgAccess(orgId) {
  try {
    const user = await getCurrentUser();
    const { data, error } = await supabase
      .from('organization_users')
      .select('id')
      .eq('organization_id', orgId)
      .eq('user_id', user.id)
      .eq('is_active', true)
      .single();

    if (error) return false;
    return !!data;
  } catch (error) {
    return false;
  }
}

// Helper: Check role permission
export async function hasRolePermission(orgId, requiredRole) {
  try {
    const user = await getCurrentUser();
    const { data, error } = await supabase
      .from('organization_users')
      .select('role')
      .eq('organization_id', orgId)
      .eq('user_id', user.id)
      .eq('is_active', true)
      .single();

    if (error) return false;

    const roleHierarchy = { owner: 0, admin: 1, manager: 2, receptionist: 3, professional: 4 };
    return roleHierarchy[data.role] <= roleHierarchy[requiredRole];
  } catch (error) {
    return false;
  }
}

export default supabase;
