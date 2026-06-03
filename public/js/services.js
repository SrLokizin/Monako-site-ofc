// public/js/services.js
import { supabase, getOrganizationId, withOrgId, handleQueryError } from './db.js';
import { logger } from './logger.js';

export const services = {
  async create(serviceData) {
    try {
      logger.info('service_create', { name: serviceData.name });
      const orgId = await getOrganizationId();

      const { data, error } = await supabase
        .from('services')
        .insert([{ ...serviceData, organization_id: orgId }])
        .select()
        .single();

      if (error) throw error;

      logger.info('service_created', { id: data.id });
      return data;
    } catch (error) {
      handleQueryError(error, 'services.create');
    }
  },

  async list(options = {}) {
    try {
      const { limit = 50, offset = 0, activeOnly = true, category = null } = options;

      let query = supabase.from('services').select('*', { count: 'exact' });

      query = await withOrgId(query);

      if (activeOnly) query = query.eq('is_active', true);
      if (category) query = query.eq('category', category);

      const { data, error, count } = await query
        .order('created_at', { ascending: false })
        .range(offset, offset + limit - 1);

      if (error) throw error;

      return { data: data || [], total: count || 0 };
    } catch (error) {
      handleQueryError(error, 'services.list');
    }
  },

  async get(id) {
    try {
      let query = supabase.from('services').select('*').eq('id', id);

      query = await withOrgId(query);

      const { data, error } = await query.single();

      if (error) throw error;

      return data;
    } catch (error) {
      handleQueryError(error, 'services.get');
    }
  },

  async update(id, updates) {
    try {
      logger.info('service_update', { id });

      const { data, error } = await supabase
        .from('services')
        .update({ ...updates, updated_at: new Date() })
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;

      return data;
    } catch (error) {
      handleQueryError(error, 'services.update');
    }
  },

  async delete(id) {
    try {
      logger.info('service_delete', { id });

      const { error } = await supabase.from('services').delete().eq('id', id);

      if (error) throw error;

      logger.info('service_deleted', { id });
    } catch (error) {
      handleQueryError(error, 'services.delete');
    }
  },

  async toggle(id) {
    try {
      const service = await this.get(id);
      return this.update(id, { is_active: !service.is_active });
    } catch (error) {
      logger.error('toggle', error);
    }
  },

  async getByCategory(category) {
    try {
      const { data, error } = await supabase
        .from('services')
        .select('*')
        .eq('category', category)
        .eq('is_active', true);

      if (error) throw error;

      return data || [];
    } catch (error) {
      logger.error('getByCategory', error);
      return [];
    }
  },

  async calculateProfit(serviceId, quantity = 1) {
    try {
      const service = await this.get(serviceId);
      const revenue = service.price * quantity;
      const cost = (service.cost || 0) * quantity;
      return { revenue, cost, profit: revenue - cost };
    } catch (error) {
      logger.error('calculateProfit', error);
      return { revenue: 0, cost: 0, profit: 0 };
    }
  },
};

export default services;
