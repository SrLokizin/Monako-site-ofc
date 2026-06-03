// public/js/realtime.js
import { supabase, getOrganizationId } from './db.js';
import { logger } from './logger.js';

export const realtime = {
  subscriptions: {},

  subscribeToClients(callback) {
    try {
      logger.info('subscribe_to_clients');
      const orgId = getOrganizationId();

      const channel = supabase
        .channel(`clients:${orgId}`)
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'clients',
            filter: `organization_id=eq.${orgId}`,
          },
          (payload) => {
            callback(payload);
          }
        )
        .subscribe();

      this.subscriptions.clients = channel;
      return channel;
    } catch (error) {
      logger.error('subscribeToClients', error);
    }
  },

  subscribeToAppointments(callback) {
    try {
      logger.info('subscribe_to_appointments');
      const orgId = getOrganizationId();

      const channel = supabase
        .channel(`appointments:${orgId}`)
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'appointments',
            filter: `organization_id=eq.${orgId}`,
          },
          (payload) => {
            callback(payload);
          }
        )
        .subscribe();

      this.subscriptions.appointments = channel;
      return channel;
    } catch (error) {
      logger.error('subscribeToAppointments', error);
    }
  },

  subscribeToTransactions(callback) {
    try {
      logger.info('subscribe_to_transactions');
      const orgId = getOrganizationId();

      const channel = supabase
        .channel(`transactions:${orgId}`)
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'transactions',
            filter: `organization_id=eq.${orgId}`,
          },
          (payload) => {
            callback(payload);
          }
        )
        .subscribe();

      this.subscriptions.transactions = channel;
      return channel;
    } catch (error) {
      logger.error('subscribeToTransactions', error);
    }
  },

  subscribeToNotifications(callback) {
    try {
      logger.info('subscribe_to_notifications');
      const { data: user } = supabase.auth.getUser();

      const channel = supabase
        .channel(`notifications:${user.user.id}`)
        .on(
          'postgres_changes',
          {
            event: 'INSERT',
            schema: 'public',
            table: 'notifications',
            filter: `recipient_id=eq.${user.user.id}`,
          },
          (payload) => {
            callback(payload.new);
          }
        )
        .subscribe();

      this.subscriptions.notifications = channel;
      return channel;
    } catch (error) {
      logger.error('subscribeToNotifications', error);
    }
  },

  unsubscribeAll() {
    try {
      logger.info('unsubscribe_all');

      Object.values(this.subscriptions).forEach((channel) => {
        supabase.removeChannel(channel);
      });

      this.subscriptions = {};
    } catch (error) {
      logger.error('unsubscribeAll', error);
    }
  },

  unsubscribe(name) {
    try {
      if (this.subscriptions[name]) {
        supabase.removeChannel(this.subscriptions[name]);
        delete this.subscriptions[name];
      }
    } catch (error) {
      logger.error('unsubscribe', error);
    }
  },
};

export default realtime;
