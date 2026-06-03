// public/js/crm.js
import { supabase, getOrganizationId } from './db.js';
import { logger } from './logger.js';

export const crm = {
  async getClientTimeline(clientId) {
    try {
      logger.info('get_client_timeline', { clientId });

      const { data: history, error: historyError } = await supabase
        .from('client_history')
        .select('*')
        .eq('client_id', clientId)
        .order('created_at', { ascending: false });

      if (historyError) throw historyError;

      const { data: appointments, error: appointmentsError } = await supabase
        .from('appointments')
        .select('id, start_time, status, services(name)')
        .eq('client_id', clientId)
        .order('start_time', { ascending: false });

      if (appointmentsError) throw appointmentsError;

      // Combinar e ordenar
      const timeline = [
        ...(history || []).map((h) => ({
          type: 'history',
          ...h,
        })),
        ...(appointments || []).map((a) => ({
          type: 'appointment',
          ...a,
          created_at: a.start_time,
        })),
      ].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

      return timeline;
    } catch (error) {
      logger.error('getClientTimeline', error);
      return [];
    }
  },

  async addNote(clientId, note) {
    try {
      logger.info('add_client_note', { clientId });

      const { data, error } = await supabase
        .from('client_history')
        .insert([
          {
            client_id: clientId,
            organization_id: await getOrganizationId(),
            action: 'note',
            description: note,
          },
        ])
        .select()
        .single();

      if (error) throw error;

      return data;
    } catch (error) {
      logger.error('addNote', error);
    }
  },

  async getSegments() {
    try {
      logger.info('get_segments');
      const orgId = await getOrganizationId();

      const { data, error } = await supabase
        .from('clients')
        .select('id, total_visits, lifetime_value, is_vip')
        .eq('organization_id', orgId);

      if (error) throw error;

      // Segmentar
      const segments = {
        vip: [],
        frequent: [],
        occasional: [],
        new: [],
        inactive: [],
      };

      (data || []).forEach((client) => {
        if (client.is_vip) {
          segments.vip.push(client);
        } else if (client.total_visits >= 10) {
          segments.frequent.push(client);
        } else if (client.total_visits >= 3) {
          segments.occasional.push(client);
        } else if (client.total_visits === 1) {
          segments.new.push(client);
        } else {
          segments.inactive.push(client);
        }
      });

      return segments;
    } catch (error) {
      logger.error('getSegments', error);
      return {};
    }
  },

  async getClientValue(clientId) {
    try {
      const { data: client, error } = await supabase
        .from('clients')
        .select('lifetime_value, total_visits, last_visit_at')
        .eq('id', clientId)
        .single();

      if (error) throw error;

      return {
        ltv: client.lifetime_value,
        visits: client.total_visits,
        lastVisit: client.last_visit_at,
      };
    } catch (error) {
      logger.error('getClientValue', error);
      return null;
    }
  },

  async tagClient(clientId, tag) {
    try {
      logger.info('tag_client', { tag });

      const { data: client, error: getError } = await supabase
        .from('clients')
        .select('tags')
        .eq('id', clientId)
        .single();

      if (getError) throw getError;

      const tags = client.tags || [];
      if (!tags.includes(tag)) {
        tags.push(tag);

        const { error: updateError } = await supabase
          .from('clients')
          .update({ tags })
          .eq('id', clientId);

        if (updateError) throw updateError;
      }

      return tags;
    } catch (error) {
      logger.error('tagClient', error);
    }
  },

  async filterByTag(tag) {
    try {
      const orgId = await getOrganizationId();

      const { data, error } = await supabase
        .from('clients')
        .select('*')
        .eq('organization_id', orgId)
        .contains('tags', [tag]);

      if (error) throw error;

      return data || [];
    } catch (error) {
      logger.error('filterByTag', error);
      return [];
    }
  },

  async getAtRiskClients() {
    try {
      logger.info('get_at_risk_clients');
      const orgId = await getOrganizationId();
      const ninetyDaysAgo = new Date();
      ninetyDaysAgo.setDate(ninetyDaysAgo.getDate() - 90);

      const { data, error } = await supabase
        .from('clients')
        .select('*')
        .eq('organization_id', orgId)
        .lt('last_visit_at', ninetyDaysAgo.toISOString())
        .gt('total_visits', 0);

      if (error) throw error;

      return data || [];
    } catch (error) {
      logger.error('getAtRiskClients', error);
      return [];
    }
  },

  async getNewClients(days = 30) {
    try {
      const orgId = await getOrganizationId();
      const daysAgo = new Date();
      daysAgo.setDate(daysAgo.getDate() - days);

      const { data, error } = await supabase
        .from('clients')
        .select('*')
        .eq('organization_id', orgId)
        .gte('created_at', daysAgo.toISOString());

      if (error) throw error;

      return data || [];
    } catch (error) {
      logger.error('getNewClients', error);
      return [];
    }
  },
};

export default crm;
