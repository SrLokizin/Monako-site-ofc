// public/js/schedule.js
import { supabase, getOrganizationId, withOrgId, handleQueryError } from './db.js';
import { logger } from './logger.js';

export const schedule = {
  async create(appointmentData) {
    try {
      logger.info('appointment_create', {
        client: appointmentData.client_id,
        service: appointmentData.service_id,
      });

      const orgId = await getOrganizationId();

      // Validar conflito
      await this._validateNoConflict(appointmentData, orgId);

      const { data, error } = await supabase
        .from('appointments')
        .insert([{ ...appointmentData, organization_id: orgId }])
        .select()
        .single();

      if (error) throw error;

      logger.info('appointment_created', { id: data.id });

      // Registrar no histórico
      await this._addHistory(data.id, 'created', 'Agendamento criado', data);

      return data;
    } catch (error) {
      if (error.message?.includes('Horário não disponível')) {
        throw error;
      }
      handleQueryError(error, 'schedule.create');
    }
  },

  async list(options = {}) {
    try {
      const { startDate, endDate, staffId, clientId, status, limit = 100 } = options;

      let query = supabase
        .from('appointments')
        .select('*, clients(name, phone, email), services(name, duration_minutes, price), staff_members(name)')
        .order('start_time', { ascending: true })
        .limit(limit);

      query = await withOrgId(query);

      if (startDate) {
        query = query.gte('start_time', new Date(startDate).toISOString());
      }
      if (endDate) {
        query = query.lte('end_time', new Date(endDate).toISOString());
      }
      if (staffId) query = query.eq('staff_id', staffId);
      if (clientId) query = query.eq('client_id', clientId);
      if (status) query = query.eq('status', status);

      const { data, error } = await query;

      if (error) throw error;

      return data || [];
    } catch (error) {
      handleQueryError(error, 'schedule.list');
    }
  },

  async get(id) {
    try {
      let query = supabase
        .from('appointments')
        .select(
          '*, clients(*), services(*), staff_members(*), appointment_history(*)'
        )
        .eq('id', id);

      query = await withOrgId(query);

      const { data, error } = await query.single();

      if (error) throw error;

      return data;
    } catch (error) {
      handleQueryError(error, 'schedule.get');
    }
  },

  async update(id, updates) {
    try {
      logger.info('appointment_update', { id });

      // Validar novo horário se mudou
      if (updates.start_time || updates.end_time) {
        const current = await this.get(id);
        const newData = { ...current, ...updates };
        await this._validateNoConflict(newData, current.organization_id, id);
      }

      const { data, error } = await supabase
        .from('appointments')
        .update({ ...updates, updated_at: new Date() })
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;

      logger.info('appointment_updated', { id });

      // Registrar mudança
      await this._addHistory(id, 'updated', 'Agendamento atualizado', updates);

      return data;
    } catch (error) {
      handleQueryError(error, 'schedule.update');
    }
  },

  async confirm(id) {
    try {
      logger.info('appointment_confirm', { id });
      return this.update(id, { status: 'confirmed' });
    } catch (error) {
      handleQueryError(error, 'schedule.confirm');
    }
  },

  async cancel(id, reason = '') {
    try {
      logger.info('appointment_cancel', { id });
      return this.update(id, { status: 'cancelled', notes: reason });
    } catch (error) {
      handleQueryError(error, 'schedule.cancel');
    }
  },

  async noShow(id, reason = '') {
    try {
      logger.info('appointment_noshow', { id });
      return this.update(id, { status: 'no_show', notes: reason });
    } catch (error) {
      handleQueryError(error, 'schedule.noShow');
    }
  },

  async complete(id, paymentMethod = 'cash', amount = null) {
    try {
      logger.info('appointment_complete', { id });

      const appointment = await this.get(id);
      const finalAmount = amount || appointment.services.price;

      // Usar função Supabase
      const { data, error } = await supabase.rpc('complete_appointment', {
        p_appointment_id: id,
        p_payment_method: paymentMethod,
        p_amount: finalAmount,
      });

      if (error) throw error;

      logger.info('appointment_completed', { id });
      return data;
    } catch (error) {
      handleQueryError(error, 'schedule.complete');
    }
  },

  async reschedule(id, newStartTime, newEndTime) {
    try {
      logger.info('appointment_reschedule', { id });

      const current = await this.get(id);

      // Validar novo conflito
      await this._validateNoConflict(
        {
          ...current,
          start_time: newStartTime,
          end_time: newEndTime,
        },
        current.organization_id,
        id
      );

      return this.update(id, {
        start_time: newStartTime,
        end_time: newEndTime,
      });
    } catch (error) {
      handleQueryError(error, 'schedule.reschedule');
    }
  },

  async getByDate(date) {
    try {
      const dateStr = new Date(date).toISOString().split('T')[0];
      const startOfDay = `${dateStr}T00:00:00`;
      const endOfDay = `${dateStr}T23:59:59`;

      const { data, error } = await supabase
        .from('appointments')
        .select('*, clients(name), services(name), staff_members(name)')
        .gte('start_time', startOfDay)
        .lte('end_time', endOfDay)
        .neq('status', 'cancelled');

      if (error) throw error;

      return data || [];
    } catch (error) {
      logger.error('getByDate', error);
      return [];
    }
  },

  async getByStaffAndDate(staffId, date) {
    try {
      const dateStr = new Date(date).toISOString().split('T')[0];
      const startOfDay = `${dateStr}T00:00:00`;
      const endOfDay = `${dateStr}T23:59:59`;

      const { data, error } = await supabase
        .from('appointments')
        .select('*, clients(name), services(name, duration_minutes)')
        .eq('staff_id', staffId)
        .gte('start_time', startOfDay)
        .lte('end_time', endOfDay)
        .neq('status', 'cancelled')
        .order('start_time', { ascending: true });

      if (error) throw error;

      return data || [];
    } catch (error) {
      logger.error('getByStaffAndDate', error);
      return [];
    }
  },

  async _validateNoConflict(appointmentData, orgId, excludeId = null) {
    try {
      let query = supabase
        .from('appointments')
        .select('id')
        .eq('organization_id', orgId)
        .eq('staff_id', appointmentData.staff_id)
        .neq('status', 'cancelled');

      if (excludeId) {
        query = query.neq('id', excludeId);
      }

      const { data: conflicts, error } = await query;

      if (error) throw error;

      // Verificar overlaps
      for (const conflict of conflicts || []) {
        const conflictData = await this.get(conflict.id);
        const appointmentStart = new Date(appointmentData.start_time);
        const appointmentEnd = new Date(appointmentData.end_time);
        const conflictStart = new Date(conflictData.start_time);
        const conflictEnd = new Date(conflictData.end_time);

        if (appointmentStart < conflictEnd && appointmentEnd > conflictStart) {
          throw new Error(
            'Horário não disponível. Profissional já possui outro agendamento nesse período.'
          );
        }
      }
    } catch (error) {
      if (error.message?.includes('Horário não disponível')) {
        throw error;
      }
      logger.error('_validateNoConflict', error);
      throw error;
    }
  },

  async _addHistory(appointmentId, action, description, data = {}) {
    try {
      const orgId = await getOrganizationId();
      const { data: user } = await supabase.auth.getUser();

      await supabase.from('appointment_history').insert([
        {
          appointment_id: appointmentId,
          action,
          organization_id: orgId,
          new_data: data,
          changed_by: user?.user?.id,
        },
      ]);
    } catch (error) {
      logger.error('_addHistory', error);
    }
  },
};

export default schedule;
