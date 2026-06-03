// public/js/email.js
import { supabase, getOrganizationId } from './db.js';
import { logger } from './logger.js';

const RESEND_KEY = import.meta.env.VITE_RESEND_API_KEY;
const SENDER_EMAIL = 'noreply@monako.com.br';

export const email = {
  async send(to, subject, html) {
    try {
      logger.info('email_send', { to, subject });

      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${RESEND_KEY}`,
        },
        body: JSON.stringify({
          from: SENDER_EMAIL,
          to,
          subject,
          html,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Erro ao enviar email');
      }

      logger.info('email_sent', { emailId: data.id });
      return data;
    } catch (error) {
      logger.error('send', error);
      throw error;
    }
  },

  async sendWelcome(email, name) {
    try {
      const html = `
        <h1>Bem-vindo ao Monako, ${name}! 🎉</h1>
        <p>Estamos felizes em ter você conosco.</p>
        <p>Comece a organizar seus agendamentos agora mesmo:</p>
        <a href="${import.meta.env.VITE_APP_URL}/dashboard" style="background-color: #FF6D29; color: white; padding: 12px 24px; border-radius: 5px; text-decoration: none; display: inline-block;">
          Acessar Dashboard
        </a>
      `;

      return this.send(email, 'Bem-vindo ao Monako! 🎉', html);
    } catch (error) {
      logger.error('sendWelcome', error);
    }
  },

  async sendPasswordReset(email, resetLink) {
    try {
      const html = `
        <h1>Redefinir Senha</h1>
        <p>Recebemos uma solicitação para redefinir sua senha.</p>
        <p>Clique no link abaixo para continuar:</p>
        <a href="${resetLink}" style="background-color: #FF6D29; color: white; padding: 12px 24px; border-radius: 5px; text-decoration: none; display: inline-block;">
          Redefinir Senha
        </a>
        <p style="color: #666; font-size: 12px; margin-top: 20px;">
          Se você não solicitou isso, ignore este email.
        </p>
      `;

      return this.send(email, 'Redefinir Senha - Monako', html);
    } catch (error) {
      logger.error('sendPasswordReset', error);
    }
  },

  async sendAppointmentReceipt(email, appointmentData) {
    try {
      const dateTime = new Date(appointmentData.start_time).toLocaleString('pt-BR');

      const html = `
        <h1>Recibo de Agendamento</h1>
        <h3>Detalhes do Serviço</h3>
        <ul>
          <li><strong>Serviço:</strong> ${appointmentData.service_name}</li>
          <li><strong>Profissional:</strong> ${appointmentData.staff_name}</li>
          <li><strong>Data/Hora:</strong> ${dateTime}</li>
          <li><strong>Valor:</strong> R$ ${appointmentData.price.toFixed(2)}</li>
        </ul>
        <h3>Estamos ansiosos para vê-lo em breve! ✨</h3>
      `;

      return this.send(email, `Recibo de Agendamento - ${appointmentData.service_name}`, html);
    } catch (error) {
      logger.error('sendAppointmentReceipt', error);
    }
  },

  async sendInvoice(organizationEmail, invoiceData) {
    try {
      const dueDate = new Date(invoiceData.due_date).toLocaleDateString('pt-BR');

      const html = `
        <h1>Fatura ${invoiceData.invoice_number}</h1>
        <p><strong>Número:</strong> ${invoiceData.invoice_number}</p>
        <p><strong>Valor:</strong> R$ ${invoiceData.amount.toFixed(2)}</p>
        <p><strong>Vencimento:</strong> ${dueDate}</p>
        <p>
          <a href="${invoiceData.pdf_url}" style="background-color: #FF6D29; color: white; padding: 12px 24px; border-radius: 5px; text-decoration: none; display: inline-block;">
            Baixar PDF
          </a>
        </p>
      `;

      return this.send(organizationEmail, `Fatura ${invoiceData.invoice_number} - Monako`, html);
    } catch (error) {
      logger.error('sendInvoice', error);
    }
  },

  async sendCancellationNotice(email, appointmentData) {
    try {
      const dateTime = new Date(appointmentData.start_time).toLocaleString('pt-BR');

      const html = `
        <h1>Agendamento Cancelado</h1>
        <p>Seu agendamento foi cancelado:</p>
        <ul>
          <li><strong>Serviço:</strong> ${appointmentData.service_name}</li>
          <li><strong>Data/Hora:</strong> ${dateTime}</li>
        </ul>
        <p>Se você cancelou por engano, entre em contato conosco.</p>
      `;

      return this.send(email, 'Agendamento Cancelado', html);
    } catch (error) {
      logger.error('sendCancellationNotice', error);
    }
  },
};

export default email;
