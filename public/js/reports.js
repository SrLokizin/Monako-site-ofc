// public/js/reports.js
import { supabase, getOrganizationId } from './db.js';
import { logger } from './logger.js';

export const reports = {
  async getFinancialMetrics(month) {
    try {
      logger.info('get_financial_metrics', { month });
      const orgId = await getOrganizationId();

      const { data, error } = await supabase
        .from('financial_summary')
        .select('*')
        .eq('organization_id', orgId)
        .eq('month', month)
        .single();

      if (error && error.code !== 'PGRST116') throw error;

      return data || null;
    } catch (error) {
      logger.error('getFinancialMetrics', error);
      return null;
    }
  },

  async getMonthlyRevenue(startDate, endDate) {
    try {
      logger.info('get_monthly_revenue', { startDate, endDate });
      const orgId = await getOrganizationId();

      const { data, error } = await supabase
        .from('transactions')
        .select('amount, created_at')
        .eq('organization_id', orgId)
        .eq('type', 'income')
        .eq('status', 'completed')
        .gte('created_at', startDate)
        .lte('created_at', endDate);

      if (error) throw error;

      const revenue = (data || []).reduce((sum, t) => sum + (t.amount || 0), 0);
      return revenue;
    } catch (error) {
      logger.error('getMonthlyRevenue', error);
      return 0;
    }
  },

  async getAverageTicket(startDate, endDate) {
    try {
      const orgId = await getOrganizationId();

      const { data, error } = await supabase
        .from('transactions')
        .select('amount')
        .eq('organization_id', orgId)
        .eq('type', 'income')
        .eq('status', 'completed')
        .gte('created_at', startDate)
        .lte('created_at', endDate);

      if (error) throw error;

      if (!data || data.length === 0) return 0;

      const total = data.reduce((sum, t) => sum + (t.amount || 0), 0);
      return total / data.length;
    } catch (error) {
      logger.error('getAverageTicket', error);
      return 0;
    }
  },

  async getRetention(month) {
    try {
      logger.info('get_retention', { month });
      const orgId = await getOrganizationId();

      const { data, error } = await supabase
        .from('financial_summary')
        .select('unique_clients, repeat_clients')
        .eq('organization_id', orgId)
        .eq('month', month)
        .single();

      if (error && error.code !== 'PGRST116') throw error;

      if (!data) return 0;

      return data.unique_clients > 0 ? (data.repeat_clients / data.unique_clients) * 100 : 0;
    } catch (error) {
      logger.error('getRetention', error);
      return 0;
    }
  },

  async getTopServices(limit = 10) {
    try {
      logger.info('get_top_services', { limit });
      const orgId = await getOrganizationId();

      const { data, error } = await supabase
        .from('appointments')
        .select('service_id, services(name, price)')
        .eq('organization_id', orgId)
        .eq('status', 'completed');

      if (error) throw error;

      // Contar ocorrências
      const counts = {};
      (data || []).forEach((appt) => {
        if (appt.service_id) {
          counts[appt.service_id] = (counts[appt.service_id] || 0) + 1;
        }
      });

      // Ordenar e retornar top N
      return Object.entries(counts)
        .sort(([, a], [, b]) => b - a)
        .slice(0, limit)
        .map(([serviceId, count]) => ({
          serviceId,
          count,
        }));
    } catch (error) {
      logger.error('getTopServices', error);
      return [];
    }
  },

  async getTopStaff(limit = 10) {
    try {
      logger.info('get_top_staff', { limit });
      const orgId = await getOrganizationId();

      const { data, error } = await supabase
        .from('appointments')
        .select('staff_id, staff_members(name)')
        .eq('organization_id', orgId)
        .eq('status', 'completed');

      if (error) throw error;

      // Contar e somar
      const stats = {};
      (data || []).forEach((appt) => {
        if (appt.staff_id) {
          if (!stats[appt.staff_id]) {
            stats[appt.staff_id] = { count: 0, name: appt.staff_members?.name };
          }
          stats[appt.staff_id].count++;
        }
      });

      return Object.values(stats)
        .sort((a, b) => b.count - a.count)
        .slice(0, limit);
    } catch (error) {
      logger.error('getTopStaff', error);
      return [];
    }
  },

  async getPeakHours(dateFrom, dateTo) {
    try {
      logger.info('get_peak_hours', { dateFrom, dateTo });
      const orgId = await getOrganizationId();

      const { data, error } = await supabase
        .from('appointments')
        .select('start_time')
        .eq('organization_id', orgId)
        .eq('status', 'completed')
        .gte('start_time', dateFrom)
        .lte('start_time', dateTo);

      if (error) throw error;

      // Contar por hora
      const hours = {};
      (data || []).forEach((appt) => {
        const hour = new Date(appt.start_time).getHours();
        hours[hour] = (hours[hour] || 0) + 1;
      });

      return Object.entries(hours)
        .map(([hour, count]) => ({ hour: parseInt(hour), count }))
        .sort((a, b) => b.count - a.count);
    } catch (error) {
      logger.error('getPeakHours', error);
      return [];
    }
  },

  async getNoShowRate(month) {
    try {
      logger.info('get_noshow_rate', { month });
      const orgId = await getOrganizationId();
      const monthStr = month.toISOString().split('T')[0].slice(0, 7);

      const { data, error } = await supabase
        .from('appointments')
        .select('status')
        .eq('organization_id', orgId)
        .ilike('start_time', `${monthStr}%`);

      if (error) throw error;

      if (!data || data.length === 0) return 0;

      const noShows = (data || []).filter((a) => a.status === 'no_show').length;
      return (noShows / data.length) * 100;
    } catch (error) {
      logger.error('getNoShowRate', error);
      return 0;
    }
  },

  async getLTV(clientId) {
    try {
      const { data: client, error } = await supabase
        .from('clients')
        .select('lifetime_value')
        .eq('id', clientId)
        .single();

      if (error) throw error;

      return client?.lifetime_value || 0;
    } catch (error) {
      logger.error('getLTV', error);
      return 0;
    }
  },

  async getCAC(month) {
    try {
      logger.info('get_cac', { month });
      const orgId = await getOrganizationId();

      const { data: metrics, error } = await supabase
        .from('financial_summary')
        .select('revenue, unique_clients')
        .eq('organization_id', orgId)
        .eq('month', month)
        .single();

      if (error && error.code !== 'PGRST116') throw error;

      if (!metrics || metrics.unique_clients === 0) return 0;

      return metrics.revenue / metrics.unique_clients;
    } catch (error) {
      logger.error('getCAC', error);
      return 0;
    }
  },

  async generateMonthlyReport(month) {
    try {
      logger.info('generate_monthly_report', { month });

      const metrics = await this.getFinancialMetrics(month);
      const revenue = await this.getMonthlyRevenue(
        `${month.toISOString().split('T')[0]}-01`,
        new Date(month.getFullYear(), month.getMonth() + 1, 0).toISOString()
      );
      const avgTicket = await this.getAverageTicket(
        `${month.toISOString().split('T')[0]}-01`,
        new Date(month.getFullYear(), month.getMonth() + 1, 0).toISOString()
      );
      const retention = await this.getRetention(month.toISOString().split('T')[0]);
      const topServices = await this.getTopServices(5);
      const topStaff = await this.getTopStaff(5);
      const noShowRate = await this.getNoShowRate(month);

      return {
        month,
        metrics,
        revenue,
        avgTicket,
        retention,
        topServices,
        topStaff,
        noShowRate,
      };
    } catch (error) {
      logger.error('generateMonthlyReport', error);
      return null;
    }
  },
};

export default reports;
