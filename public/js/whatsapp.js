// public/js/whatsapp.js
import axios from 'axios';
import { supabase, getOrganizationId } from './db.js';
import { logger } from './logger.js';

const WHATSAPP_API_URL = 'https://graph.instagram.com/v18.0';

export class WhatsAppClient {
  constructor(businessAccountId, accessToken) {
    this.businessAccountId = businessAccountId;
    this.accessToken = accessToken;
    this.phoneNumberId = null;
  }

  async initialize() {
    try {
      const response = await axios.get(
        `${WHATSAPP_API_URL}/${this.businessAccountId}/phone_numbers`,
        { headers: { Authorization: `Bearer ${this.accessToken}` } }
      );

      this.phoneNumberId = response.data.data[0].id;
      logger.info('whatsapp_initialized', { phoneNumberId: this.phoneNumberId });
    } catch (error) {
      logger.error('whatsapp_initialize', error);
      throw new Error('Erro ao inicializar WhatsApp');
    }
  }

  async sendMessage(phoneNumber, message) {
    try {
      logger.info('whatsapp_send_message', { phone: phoneNumber });

      const response = await axios.post(
        `${WHATSAPP_API_URL}/${this.phoneNumberId}/messages`,
        {
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: phoneNumber.replace(/\D/g, ''),
          type: 'text',
          text: { body: message },
        },
        { headers: { Authorization: `Bearer ${this.accessToken}` } }
      );

      const messageId = response.data.messages[0].id;
      logger.info('whatsapp_message_sent', { messageId });

      return messageId;
    } catch (error) {
      logger.error('sendMessage', error);
      throw new Error('Erro ao enviar mensagem WhatsApp');
    }
  }

  async sendTemplate(phoneNumber, templateName, parameters = []) {
    try {
      logger.info('whatsapp_send_template', { template: templateName });

      const response = await axios.post(
        `${WHATSAPP_API_URL}/${this.phoneNumberId}/messages`,
        {
          messaging_product: 'whatsapp',
          to: phoneNumber.replace(/\D/g, ''),
          type: 'template',
          template: {
            name: templateName,
            language: { code: 'pt_BR' },
            components: [
              {
                type: 'body',
                parameters: parameters.map((p) => ({ type: 'text', text: p })),
              },
            ],
          },
        },
        { headers: { Authorization: `Bearer ${this.accessToken}` } }
      );

      return response.data.messages[0].id;
    } catch (error) {
      logger.error('sendTemplate', error);
      throw new Error('Erro ao enviar template WhatsApp');
    }
  }

  async sendImage(phoneNumber, imageUrl, caption = '') {
    try {
      const response = await axios.post(
        `${WHATSAPP_API_URL}/${this.phoneNumberId}/messages`,
        {
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: phoneNumber.replace(/\D/g, ''),
          type: 'image',
          image: { link: imageUrl, caption },
        },
        { headers: { Authorization: `Bearer ${this.accessToken}` } }
      );

      return response.data.messages[0].id;
    } catch (error) {
      logger.error('sendImage', error);
      throw error;
    }
  }
}

export const whatsapp = {
  async sendAppointmentReminder(appointmentId) {
    try {
      logger.info('send_appointment_reminder', { appointmentId });

      const { data: appointment } = await supabase
        .from('appointments')
        .select('*, clients(name, phone), services(name), organizations(id)')
        .eq('id', appointmentId)
        .single();

      if (!appointment || !appointment.clients?.phone) return;

      const { data: whatsappConfig } = await supabase
        .from('whatsapp_integrations')
        .select('*')
        .eq('organization_id', appointment.organizations.id)
        .single();

      if (!whatsappConfig) return;

      const client = new WhatsAppClient(whatsappConfig.business_account_id, whatsappConfig.access_token);
      await client.initialize();

      const startTime = new Date(appointment.start_time);
      const message = `Olá ${appointment.clients.name}! 👋\n\nLembrete: Seu agendamento de ${appointment.services.name} é amanhã às ${startTime.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}\n\nEstamos ansiosos para vê-lo!\n\n✨ Monako`;

      const messageId = await client.sendMessage(appointment.clients.phone, message);

      // Registrar notificação
      await supabase.from('notifications').insert({
        organization_id: appointment.organizations.id,
        recipient_phone: appointment.clients.phone,
        type: 'appointment_reminder',
        title: 'Lembrete de Agendamento',
        message,
        channel: 'whatsapp',
        status: 'delivered',
        external_id: messageId,
        sent_at: new Date(),
      });

      logger.info('reminder_sent');
    } catch (error) {
      logger.error('sendAppointmentReminder', error);
    }
  },

  async sendAppointmentConfirmation(appointmentId) {
    try {
      logger.info('send_appointment_confirmation', { appointmentId });

      const { data: appointment } = await supabase
        .from('appointments')
        .select(
          '*, clients(name, phone), services(name), staff_members(name), organizations(id)'
        )
        .eq('id', appointmentId)
        .single();

      if (!appointment || !appointment.clients?.phone) return;

      const { data: whatsappConfig } = await supabase
        .from('whatsapp_integrations')
        .select('*')
        .eq('organization_id', appointment.organizations.id)
        .single();

      if (!whatsappConfig) return;

      const client = new WhatsAppClient(whatsappConfig.business_account_id, whatsappConfig.access_token);
      await client.initialize();

      const startTime = new Date(appointment.start_time);
      const message = `✅ Agendamento Confirmado!\n\nOlá ${appointment.clients.name}!\n\n📅 Data: ${startTime.toLocaleDateString('pt-BR')}\n🕐 Horário: ${startTime.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}\n💇 Serviço: ${appointment.services.name}\n👤 Profissional: ${appointment.staff_members.name}\n\nEstamos ansiosos para vê-lo em breve!\n✨ Monako`;

      const messageId = await client.sendMessage(appointment.clients.phone, message);

      // Registrar
      await supabase.from('notifications').insert({
        organization_id: appointment.organizations.id,
        recipient_phone: appointment.clients.phone,
        type: 'appointment_confirmed',
        channel: 'whatsapp',
        status: 'delivered',
        external_id: messageId,
        sent_at: new Date(),
      });

      logger.info('confirmation_sent');
    } catch (error) {
      logger.error('sendAppointmentConfirmation', error);
    }
  },

  async sendPaymentReceipt(transactionId) {
    try {
      logger.info('send_payment_receipt', { transactionId });

      const { data: transaction } = await supabase
        .from('transactions')
        .select('*, appointments(clients(phone), services(name)), organizations(id)')
        .eq('id', transactionId)
        .single();

      if (!transaction) return;

      const client_phone = transaction.appointments?.clients?.phone;
      if (!client_phone) return;

      const message = `Pagamento Recebido ✅\n\nValor: R$ ${transaction.amount.toFixed(2)}\nMétodo: ${transaction.method}\nData: ${new Date().toLocaleDateString('pt-BR')}\n\nObrigado!\n✨ Monako`;

      logger.info('receipt_sent');
    } catch (error) {
      logger.error('sendPaymentReceipt', error);
    }
  },
};

export default whatsapp;
