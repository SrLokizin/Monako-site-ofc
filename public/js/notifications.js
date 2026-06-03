// public/js/notifications.js
import { supabase, getOrganizationId } from './db.js';
import { logger } from './logger.js';

export const notifications = {
  subscribe(organizationId, callback) {
    try {
      logger.info('notifications_subscribe', { orgId: organizationId });

      const channel = supabase
        .channel(`notifications:${organizationId}`)
        .on(
          'postgres_changes',
          {
            event: 'INSERT',
            schema: 'public',
            table: 'notifications',
            filter: `organization_id=eq.${organizationId}`,
          },
          (payload) => {
            callback(payload.new);
          }
        )
        .subscribe();

      return channel;
    } catch (error) {
      logger.error('subscribe', error);
    }
  },

  show(message, type = 'info', duration = 3000) {
    try {
      const toast = document.createElement('div');
      toast.className = `toast toast-${type}`;
      toast.textContent = message;
      toast.style.cssText = `
        position: fixed;
        bottom: 20px;
        right: 20px;
        background: ${type === 'error' ? '#E05757' : type === 'success' ? '#4CAF7D' : '#FF6D29'};
        color: white;
        padding: 16px 20px;
        border-radius: 8px;
        z-index: 9999;
        animation: slideIn 0.3s ease;
      `;

      document.body.appendChild(toast);

      setTimeout(() => {
        toast.style.animation = 'slideOut 0.3s ease';
        setTimeout(() => toast.remove(), 300);
      }, duration);
    } catch (error) {
      logger.error('show', error);
    }
  },

  async create(data) {
    try {
      const { error } = await supabase.from('notifications').insert([data]);

      if (error) throw error;

      logger.info('notification_created');
    } catch (error) {
      logger.error('create', error);
    }
  },

  async list(options = {}) {
    try {
      const { limit = 20, unreadOnly = false } = options;
      const { data: user } = await supabase.auth.getUser();

      let query = supabase
        .from('notifications')
        .select('*')
        .eq('recipient_id', user.user.id)
        .order('created_at', { ascending: false })
        .limit(limit);

      if (unreadOnly) {
        query = query.is('read_at', null);
      }

      const { data, error } = await query;

      if (error) throw error;

      return data || [];
    } catch (error) {
      logger.error('list', error);
      return [];
    }
  },

  async markRead(id) {
    try {
      const { error } = await supabase
        .from('notifications')
        .update({ read_at: new Date() })
        .eq('id', id);

      if (error) throw error;

      logger.info('notification_marked_read');
    } catch (error) {
      logger.error('markRead', error);
    }
  },

  async markAllRead() {
    try {
      const { data: user } = await supabase.auth.getUser();

      const { error } = await supabase
        .from('notifications')
        .update({ read_at: new Date() })
        .eq('recipient_id', user.user.id)
        .is('read_at', null);

      if (error) throw error;

      logger.info('all_notifications_marked_read');
    } catch (error) {
      logger.error('markAllRead', error);
    }
  },

  async delete(id) {
    try {
      const { error } = await supabase.from('notifications').delete().eq('id', id);

      if (error) throw error;

      logger.info('notification_deleted');
    } catch (error) {
      logger.error('delete', error);
    }
  },

  async getUnreadCount() {
    try {
      const { data: user } = await supabase.auth.getUser();

      const { data, error } = await supabase
        .from('notifications')
        .select('id', { count: 'exact' })
        .eq('recipient_id', user.user.id)
        .is('read_at', null);

      if (error) throw error;

      return data?.length || 0;
    } catch (error) {
      logger.error('getUnreadCount', error);
      return 0;
    }
  },
};

export default notifications;
