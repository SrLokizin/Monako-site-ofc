// public/js/staff.js
import { supabase, getOrganizationId, withOrgId, handleQueryError } from './db.js';
import { logger } from './logger.js';

export const staff = {
  async create(staffData) {
    try {
      logger.info('staff_create', { name: staffData.name });
      const orgId = await getOrganizationId();

      const { data, error } = await supabase
        .from('staff_members')
        .insert([{ ...staffData, organization_id: orgId }])
        .select()
        .single();

      if (error) throw error;

      logger.info('staff_created', { id: data.id });
      return data;
    } catch (error) {
      handleQueryError(error, 'staff.create');
    }
  },

  async list(options = {}) {
    try {
      const { limit = 50, offset = 0, activeOnly = true } = options;

      let query = supabase.from('staff_members').select('*', { count: 'exact' });

      query = await withOrgId(query);

      if (activeOnly) query = query.eq('status', 'active');

      const { data, error, count } = await query
        .order('name', { ascending: true })
        .range(offset, offset + limit - 1);

      if (error) throw error;

      return { data: data || [], total: count || 0 };
    } catch (error) {
      handleQueryError(error, 'staff.list');
    }
  },

  async get(id) {
    try {
      let query = supabase
        .from('staff_members')
        .select(`*, staff_working_hours(*), staff_services(*)`);

      query = await withOrgId(query);
      query = query.eq('id', id);

      const { data, error } = await query.single();

      if (error) throw error;

      return data;
    } catch (error) {
      handleQueryError(error, 'staff.get');
    }
  },

  async update(id, updates) {
    try {
      logger.info('staff_update', { id });

      const { data, error } = await supabase
        .from('staff_members')
        .update({ ...updates, updated_at: new Date() })
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;

      return data;
    } catch (error) {
      handleQueryError(error, 'staff.update');
    }
  },

  async delete(id) {
    try {
      logger.info('staff_delete', { id });

      const { error } = await supabase.from('staff_members').delete().eq('id', id);

      if (error) throw error;

      logger.info('staff_deleted', { id });
    } catch (error) {
      handleQueryError(error, 'staff.delete');
    }
  },

  async setWorkingHours(staffId, dayOfWeek, startTime, endTime) {
    try {
      logger.info('setWorkingHours', { staffId, dayOfWeek });

      const { data, error } = await supabase
        .from('staff_working_hours')
        .upsert(
          {
            staff_id: staffId,
            day_of_week: dayOfWeek,
            start_time: startTime,
            end_time: endTime,
            is_working: true,
          },
          { onConflict: 'staff_id,day_of_week' }
        )
        .select()
        .single();

      if (error) throw error;

      return data;
    } catch (error) {
      handleQueryError(error, 'setWorkingHours');
    }
  },

  async getWorkingHours(staffId) {
    try {
      const { data, error } = await supabase
        .from('staff_working_hours')
        .select('*')
        .eq('staff_id', staffId)
        .order('day_of_week', { ascending: true });

      if (error) throw error;

      return data || [];
    } catch (error) {
      logger.error('getWorkingHours', error);
      return [];
    }
  },

  async addService(staffId, serviceId, durationMinutes = null, price = null) {
    try {
      logger.info('addService', { staffId, serviceId });

      const { data, error } = await supabase
        .from('staff_services')
        .insert([
          {
            staff_id: staffId,
            service_id: serviceId,
            duration_minutes: durationMinutes,
            price,
          },
        ])
        .select()
        .single();

      if (error) throw error;

      return data;
    } catch (error) {
      handleQueryError(error, 'addService');
    }
  },

  async removeService(staffId, serviceId) {
    try {
      logger.info('removeService', { staffId, serviceId });

      const { error } = await supabase
        .from('staff_services')
        .delete()
        .eq('staff_id', staffId)
        .eq('service_id', serviceId);

      if (error) throw error;
    } catch (error) {
      handleQueryError(error, 'removeService');
    }
  },

  async getServices(staffId) {
    try {
      const { data, error } = await supabase
        .from('staff_services')
        .select('*, services(*)')
        .eq('staff_id', staffId);

      if (error) throw error;

      return data || [];
    } catch (error) {
      logger.error('getServices', error);
      return [];
    }
  },

  async setAvailability(staffId, dateFrom, dateTo, type, reason = '', timeFrom = null, timeTo = null) {
    try {
      logger.info('setAvailability', { staffId, type });

      const { data, error } = await supabase
        .from('staff_availability')
        .insert([
          {
            staff_id: staffId,
            date_from: dateFrom,
            date_to: dateTo,
            time_from: timeFrom,
            time_to: timeTo,
            type,
            reason,
          },
        ])
        .select()
        .single();

      if (error) throw error;

      return data;
    } catch (error) {
      handleQueryError(error, 'setAvailability');
    }
  },

  async getAvailability(staffId, dateFrom, dateTo) {
    try {
      const { data, error } = await supabase
        .from('staff_availability')
        .select('*')
        .eq('staff_id', staffId)
        .gte('date_from', dateFrom)
        .lte('date_to', dateTo);

      if (error) throw error;

      return data || [];
    } catch (error) {
      logger.error('getAvailability', error);
      return [];
    }
  },

  async isAvailableAt(staffId, startTime, endTime) {
    try {
      const date = new Date(startTime).toISOString().split('T')[0];

      const { data: conflicts, error } = await supabase
        .from('staff_availability')
        .select('*')
        .eq('staff_id', staffId)
        .lte('date_from', date)
        .gte('date_to', date)
        .in('type', ['vacation', 'unavailable', 'sick']);

      if (error) throw error;

      return conflicts.length === 0;
    } catch (error) {
      logger.error('isAvailableAt', error);
      return true;
    }
  },
};

export default staff;
