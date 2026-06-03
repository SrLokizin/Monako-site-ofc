// public/js/clients.js
import { supabase, getOrganizationId, withOrgId, handleQueryError, getCurrentUser } from './db.js';
import { logger } from './logger.js';

export const clients = {
  async create(clientData) {
    try {
      logger.info('client_create', { name: clientData.name });
      const orgId = await getOrganizationId();

      const { data, error } = await supabase
        .from('clients')
        .insert([{ ...clientData, organization_id: orgId }])
        .select()
        .single();

      if (error) throw error;

      logger.info('client_created', { id: data.id });
      return data;
    } catch (error) {
      handleQueryError(error, 'clients.create');
    }
  },

  async list(options = {}) {
    try {
      const { limit = 20, offset = 0, search = '', status = 'active' } = options;

      let query = supabase
        .from('clients')
        .select('*', { count: 'exact' });

      query = await withOrgId(query);

      if (status) query = query.eq('status', status);

      if (search) {
        query = query.or(
          `name.ilike.%${search}%,email.ilike.%${search}%,phone.ilike.%${search}%`
        );
      }

      const { data, error, count } = await query
        .order('created_at', { ascending: false })
        .range(offset, offset + limit - 1);

      if (error) throw error;

      return { data: data || [], total: count || 0 };
    } catch (error) {
      handleQueryError(error, 'clients.list');
    }
  },

  async get(id) {
    try {
      let query = supabase
        .from('clients')
        .select('*, client_history(*)')
        .eq('id', id);

      query = await withOrgId(query);

      const { data, error } = await query.single();

      if (error) throw error;

      return data;
    } catch (error) {
      handleQueryError(error, 'clients.get');
    }
  },

  async update(id, updates) {
    try {
      logger.info('client_update', { id });

      const { data, error } = await supabase
        .from('clients')
        .update({ ...updates, updated_at: new Date() })
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;

      await this.addHistory(id, 'updated', 'Cliente atualizado', updates);

      return data;
    } catch (error) {
      handleQueryError(error, 'clients.update');
    }
  },

  async delete(id) {
    try {
      logger.info('client_delete', { id });

      const { error } = await supabase.from('clients').delete().eq('id', id);

      if (error) throw error;

      await this.addHistory(id, 'deleted', 'Cliente deletado');

      logger.info('client_deleted', { id });
    } catch (error) {
      handleQueryError(error, 'clients.delete');
    }
  },

  async archive(id) {
    logger.info('client_archive', { id });
    return this.update(id, { status: 'archived' });
  },

  async addHistory(clientId, action, description, data = {}) {
    try {
      const orgId = await getOrganizationId();
      const user = await getCurrentUser();

      await supabase.from('client_history').insert([
        {
          client_id: clientId,
          organization_id: orgId,
          action,
          description,
          data,
          created_by: user?.id,
        },
      ]);
    } catch (error) {
      logger.error('addHistory', error);
    }
  },

  async getHistory(clientId, limit = 50) {
    try {
      const { data, error } = await supabase
        .from('client_history')
        .select('*')
        .eq('client_id', clientId)
        .order('created_at', { ascending: false })
        .limit(limit);

      if (error) throw error;

      return data || [];
    } catch (error) {
      logger.error('getHistory', error);
      return [];
    }
  },

  async addTag(clientId, tag) {
    try {
      const client = await this.get(clientId);
      const tags = client.tags || [];
      if (!tags.includes(tag)) {
        tags.push(tag);
        return this.update(clientId, { tags });
      }
      return client;
    } catch (error) {
      logger.error('addTag', error);
    }
  },

  async removeTag(clientId, tag) {
    try {
      const client = await this.get(clientId);
      const tags = (client.tags || []).filter((t) => t !== tag);
      return this.update(clientId, { tags });
    } catch (error) {
      logger.error('removeTag', error);
    }
  },

  async search(searchTerm) {
    try {
      const { data, error } = await supabase
        .from('clients')
        .select('*')
        .or(`name.ilike.%${searchTerm}%,email.ilike.%${searchTerm}%,phone.ilike.%${searchTerm}%`)
        .limit(10);

      if (error) throw error;

      return data || [];
    } catch (error) {
      logger.error('search', error);
      return [];
    }
  },
};

export default clients;
