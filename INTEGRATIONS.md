# INTEGRAÇÕES - MONAKO SaaS

## 🛒 ASAAS - PAGAMENTOS & COBRANÇA

### Setup Inicial

```javascript
// src/js/billing.js
import axios from 'axios';

const ASAAS_API = 'https://api.asaas.com/v3';
const ASAAS_KEY = import.meta.env.VITE_ASAAS_API_KEY;

// Criar cliente no Asaas
export async function createAsaasCustomer(organizationData) {
  try {
    const response = await axios.post(`${ASAAS_API}/customers`, {
      name: organizationData.name,
      email: organizationData.email,
      phone: organizationData.phone,
      cpfCnpj: organizationData.cpf_cnpj,
      address: organizationData.address,
      addressNumber: organizationData.number,
      complement: organizationData.complement,
      city: organizationData.city,
      state: organizationData.state,
      postalCode: organizationData.postal_code,
      notificationDisabled: false,
      additionalEmails: organizationData.additional_emails
    }, {
      headers: { 'access_token': ASAAS_KEY }
    });
    
    return response.data.id;
  } catch (error) {
    console.error('Asaas customer creation failed:', error.response?.data || error);
    throw error;
  }
}

// Criar assinatura recorrente
export async function createSubscription(customerId, planId, organizationId) {
  const plans = {
    free: { price: 0, description: 'Plano Gratuito' },
    starter: { price: 99, description: 'Plano Starter' },
    pro: { price: 299, description: 'Plano Pro' },
    business: { price: 799, description: 'Plano Business' }
  };
  
  if (plans[planId].price === 0) {
    // Plano gratuito, não criar assinatura no Asaas
    return null;
  }
  
  try {
    const response = await axios.post(`${ASAAS_API}/subscriptions`, {
      customerId,
      billingType: 'MONTH',
      nextDueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
      value: plans[planId].price,
      description: plans[planId].description,
      cycle: 'MONTHLY',
      maxPaymentAttempts: 3
    }, {
      headers: { 'access_token': ASAAS_KEY }
    });
    
    // Salvar subscription ID no banco
    await saveAsaasSubscription(organizationId, response.data.id, planId);
    
    return response.data.id;
  } catch (error) {
    console.error('Subscription creation failed:', error.response?.data || error);
    throw error;
  }
}

// Criar PIX (payment)
export async function createPixPayment(customerId, amount, description) {
  try {
    const response = await axios.post(`${ASAAS_API}/payments`, {
      customerId,
      billingType: 'PIX',
      value: amount,
      description,
      dueDate: new Date().toISOString().split('T')[0],
      notificationDisabled: false
    }, {
      headers: { 'access_token': ASAAS_KEY }
    });
    
    return {
      paymentId: response.data.id,
      qrCode: response.data.brCode,
      expiresAt: response.data.expirationDate
    };
  } catch (error) {
    console.error('PIX payment creation failed:', error.response?.data || error);
    throw error;
  }
}

// Checkout Link
export async function generateCheckoutLink(customerId, amount, description) {
  try {
    const response = await axios.post(`${ASAAS_API}/payments`, {
      customerId,
      billingType: 'CREDIT_CARD',
      value: amount,
      description,
      dueDate: new Date().toISOString().split('T')[0],
      chargeOn: 'DESCRIPTION'
    }, {
      headers: { 'access_token': ASAAS_KEY }
    });
    
    return response.data.invoiceUrl;
  } catch (error) {
    console.error('Checkout link generation failed:', error.response?.data || error);
    throw error;
  }
}
```

### Webhooks Asaas

```javascript
// api/webhooks/asaas.js
import { supabase } from '@/integrations/supabase/client';

export async function handleAsaasWebhook(req, res) {
  const event = req.body;
  const token = req.headers['asaas-access-token'];
  
  // Validar token
  if (token !== process.env.ASAAS_WEBHOOK_TOKEN) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  
  try {
    switch (event.event) {
      case 'payment_received':
        await handlePaymentReceived(event.payment);
        break;
      case 'payment_failed':
        await handlePaymentFailed(event.payment);
        break;
      case 'payment_overdue':
        await handlePaymentOverdue(event.payment);
        break;
      case 'subscription_created':
        await handleSubscriptionCreated(event.subscription);
        break;
      case 'subscription_cancelled':
        await handleSubscriptionCancelled(event.subscription);
        break;
      case 'subscription_renewed':
        await handleSubscriptionRenewed(event.subscription);
        break;
    }
    
    res.json({ success: true });
  } catch (error) {
    console.error('Webhook error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}

async function handlePaymentReceived(paymentData) {
  const { data: org } = await supabase
    .from('organizations')
    .select('id')
    .eq('asaas_subscription_id', paymentData.id)
    .single();
  
  if (org) {
    await supabase
      .from('invoices')
      .update({ status: 'paid', paid_at: new Date() })
      .eq('asaas_invoice_id', paymentData.id);
    
    // Enviar notificação
    await supabase
      .from('notifications')
      .insert({
        organization_id: org.id,
        type: 'payment_received',
        title: 'Pagamento Recebido',
        message: `Pagamento de R$ ${paymentData.value} recebido com sucesso`,
        channel: 'in_app',
        status: 'sent'
      });
  }
}

async function handlePaymentFailed(paymentData) {
  const { data: org } = await supabase
    .from('organizations')
    .select('id')
    .eq('asaas_subscription_id', paymentData.id)
    .single();
  
  if (org) {
    await supabase
      .from('invoices')
      .update({ status: 'overdue' })
      .eq('asaas_invoice_id', paymentData.id);
  }
}

async function handleSubscriptionRenewed(subData) {
  const { data: org } = await supabase
    .from('organizations')
    .select('id')
    .eq('asaas_subscription_id', subData.id)
    .single();
  
  if (org) {
    await supabase
      .from('subscriptions')
      .update({
        current_period_end: new Date(new Date().getTime() + 30 * 24 * 60 * 60 * 1000),
        status: 'active'
      })
      .eq('asaas_subscription_id', subData.id);
  }
}
```

---

## 💬 WHATSAPP BUSINESS API

### Setup & Envio de Mensagens

```javascript
// src/js/whatsapp.js
import axios from 'axios';
import { supabase } from '@/integrations/supabase/client';

const WHATSAPP_API_URL = 'https://graph.instagram.com/v18.0';

export class WhatsAppClient {
  constructor(businessAccountId, accessToken) {
    this.businessAccountId = businessAccountId;
    this.accessToken = accessToken;
    this.phoneNumberId = null;
  }
  
  // Inicializar cliente
  async initialize() {
    try {
      const response = await axios.get(
        `${WHATSAPP_API_URL}/${this.businessAccountId}/phone_numbers`,
        { headers: { Authorization: `Bearer ${this.accessToken}` } }
      );
      this.phoneNumberId = response.data.data[0].id;
    } catch (error) {
      console.error('WhatsApp initialization failed:', error);
      throw error;
    }
  }
  
  // Enviar mensagem de texto
  async sendMessage(phoneNumber, message) {
    try {
      const response = await axios.post(
        `${WHATSAPP_API_URL}/${this.phoneNumberId}/messages`,
        {
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: phoneNumber.replace(/\D/g, ''),
          type: 'text',
          text: { body: message }
        },
        { headers: { Authorization: `Bearer ${this.accessToken}` } }
      );
      
      return response.data.messages[0].id;
    } catch (error) {
      console.error('Failed to send WhatsApp message:', error.response?.data || error);
      throw error;
    }
  }
  
  // Enviar template (para mensagens automáticas)
  async sendTemplate(phoneNumber, templateName, parameters = []) {
    try {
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
                parameters: parameters.map(p => ({ type: 'text', text: p }))
              }
            ]
          }
        },
        { headers: { Authorization: `Bearer ${this.accessToken}` } }
      );
      
      return response.data.messages[0].id;
    } catch (error) {
      console.error('Failed to send template:', error.response?.data || error);
      throw error;
    }
  }
  
  // Enviar imagem
  async sendImage(phoneNumber, imageUrl, caption = '') {
    try {
      const response = await axios.post(
        `${WHATSAPP_API_URL}/${this.phoneNumberId}/messages`,
        {
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: phoneNumber.replace(/\D/g, ''),
          type: 'image',
          image: { link: imageUrl, caption }
        },
        { headers: { Authorization: `Bearer ${this.accessToken}` } }
      );
      
      return response.data.messages[0].id;
    } catch (error) {
      console.error('Failed to send image:', error.response?.data || error);
      throw error;
    }
  }
}

// Funções auxiliares
export async function sendAppointmentReminder(appointmentId) {
  const { data: appointment } = await supabase
    .from('appointments')
    .select(`
      *,
      clients(name, phone),
      services(name),
      organizations(id)
    `)
    .eq('id', appointmentId)
    .single();
  
  if (!appointment || !appointment.clients.phone) return;
  
  const { data: whatsappConfig } = await supabase
    .from('whatsapp_integrations')
    .select('*')
    .eq('organization_id', appointment.organizations.id)
    .single();
  
  if (!whatsappConfig) return;
  
  const client = new WhatsAppClient(
    whatsappConfig.business_account_id,
    whatsappConfig.access_token
  );
  
  const message = `
Olá ${appointment.clients.name}! 👋

Confirmamos seu agendamento para amanhã!

📅 ${new Date(appointment.start_time).toLocaleDateString('pt-BR')}
🕐 ${new Date(appointment.start_time).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
💇 ${appointment.services.name}

Em caso de dúvidas, nos chame! ✨
  `.trim();
  
  try {
    const messageId = await client.sendMessage(
      appointment.clients.phone,
      message
    );
    
    // Registrar envio
    await supabase
      .from('notifications')
      .insert({
        organization_id: appointment.organizations.id,
        recipient_phone: appointment.clients.phone,
        type: 'appointment_reminder',
        title: 'Lembrete de Agendamento',
        message,
        channel: 'whatsapp',
        status: 'delivered',
        external_id: messageId,
        sent_at: new Date()
      });
  } catch (error) {
    console.error('Failed to send reminder:', error);
  }
}

// Mensagem de confirmação de agendamento
export async function sendAppointmentConfirmation(appointmentId) {
  const { data: appointment } = await supabase
    .from('appointments')
    .select(`
      *,
      clients(name, phone),
      services(name),
      staff_members(name),
      organizations(id)
    `)
    .eq('id', appointmentId)
    .single();
  
  if (!appointment || !appointment.clients.phone) return;
  
  const { data: whatsappConfig } = await supabase
    .from('whatsapp_integrations')
    .select('*')
    .eq('organization_id', appointment.organizations.id)
    .single();
  
  if (!whatsappConfig) return;
  
  const client = new WhatsAppClient(
    whatsappConfig.business_account_id,
    whatsappConfig.access_token
  );
  
  const message = `
✅ Agendamento Confirmado!

Olá ${appointment.clients.name}!

Seu agendamento foi confirmado com sucesso.

📅 Data: ${new Date(appointment.start_time).toLocaleDateString('pt-BR')}
🕐 Horário: ${new Date(appointment.start_time).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
💇 Serviço: ${appointment.services.name}
👤 Profissional: ${appointment.staff_members.name}

Estamos ansiosos para vê-lo em breve!
  `.trim();
  
  const messageId = await client.sendMessage(
    appointment.clients.phone,
    message
  );
  
  await supabase
    .from('notifications')
    .insert({
      organization_id: appointment.organizations.id,
      recipient_phone: appointment.clients.phone,
      type: 'appointment_confirmed',
      channel: 'whatsapp',
      status: 'delivered',
      external_id: messageId,
      sent_at: new Date()
    });
}

// Webhook para receber mensagens
export async function handleWhatsAppWebhook(req, res) {
  const token = req.query['hub.verify_token'];
  
  if (token === process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN) {
    res.send(req.query['hub.challenge']);
    return;
  }
  
  const message = req.body.entry[0].changes[0].value;
  
  if (message.messages && message.messages[0]) {
    const incomingMessage = message.messages[0];
    
    // Registrar mensagem recebida
    await supabase
      .from('notifications')
      .insert({
        type: 'whatsapp_received',
        channel: 'whatsapp',
        external_id: incomingMessage.id,
        message: incomingMessage.text?.body || '[mídia]',
        status: 'delivered',
        metadata: incomingMessage
      });
  }
  
  res.json({ success: true });
}
```

---

## 📧 RESEND - EMAILS

### Setup & Templates

```javascript
// src/js/email.js
import { Resend } from 'resend';
import { supabase } from '@/integrations/supabase/client';

const resend = new Resend(import.meta.env.VITE_RESEND_API_KEY);
const SENDER_EMAIL = 'noreply@monako.com.br';

export async function sendWelcomeEmail(email, name) {
  try {
    await resend.emails.send({
      from: SENDER_EMAIL,
      to: email,
      subject: 'Bem-vindo ao Monako! 🎉',
      html: `
        <h1>Bem-vindo ao Monako, ${name}!</h1>
        <p>Estamos felizes em ter você conosco.</p>
        <p>Comece a organizar seus agendamentos agora mesmo.</p>
        <a href="${process.env.VITE_APP_URL}/dashboard" style="background-color: #FF6D29; color: white; padding: 10px 20px; border-radius: 5px; text-decoration: none;">
          Acessar Dashboard
        </a>
      `
    });
  } catch (error) {
    console.error('Email error:', error);
  }
}

export async function sendPasswordResetEmail(email, resetLink) {
  try {
    await resend.emails.send({
      from: SENDER_EMAIL,
      to: email,
      subject: 'Redefinir sua Senha - Monako',
      html: `
        <h1>Redefinir Senha</h1>
        <p>Recebemos uma solicitação para redefinir sua senha.</p>
        <p>Clique no link abaixo para continuar:</p>
        <a href="${resetLink}" style="background-color: #FF6D29; color: white; padding: 10px 20px; border-radius: 5px; text-decoration: none;">
          Redefinir Senha
        </a>
        <p style="color: #666; font-size: 12px; margin-top: 20px;">
          Se você não solicitou isso, ignore este email.
        </p>
      `
    });
  } catch (error) {
    console.error('Email error:', error);
  }
}

export async function sendAppointmentReceipt(email, appointmentData) {
  try {
    const dateTime = new Date(appointmentData.start_time).toLocaleString('pt-BR');
    
    await resend.emails.send({
      from: SENDER_EMAIL,
      to: email,
      subject: `Recibo de Agendamento - ${appointmentData.service_name}`,
      html: `
        <h1>Recibo de Agendamento</h1>
        
        <h3>Detalhes do Serviço</h3>
        <ul>
          <li><strong>Serviço:</strong> ${appointmentData.service_name}</li>
          <li><strong>Profissional:</strong> ${appointmentData.staff_name}</li>
          <li><strong>Data/Hora:</strong> ${dateTime}</li>
          <li><strong>Valor:</strong> R$ ${appointmentData.price.toFixed(2)}</li>
        </ul>
        
        <h3>Estamos ansiosos para vê-lo em breve!</h3>
      `
    });
  } catch (error) {
    console.error('Email error:', error);
  }
}

export async function sendInvoiceEmail(organizationId, invoiceId) {
  const { data: invoice } = await supabase
    .from('invoices')
    .select('*, organizations(name, email)')
    .eq('id', invoiceId)
    .single();
  
  if (!invoice) return;
  
  try {
    await resend.emails.send({
      from: SENDER_EMAIL,
      to: invoice.organizations.email,
      subject: `Fatura ${invoice.invoice_number} - Monako`,
      html: `
        <h1>Fatura</h1>
        <p><strong>Número:</strong> ${invoice.invoice_number}</p>
        <p><strong>Valor:</strong> R$ ${invoice.amount.toFixed(2)}</p>
        <p><strong>Vencimento:</strong> ${new Date(invoice.due_date).toLocaleDateString('pt-BR')}</p>
        <p><a href="${invoice.pdf_url}">Baixar PDF</a></p>
      `
    });
  } catch (error) {
    console.error('Email error:', error);
  }
}
```

---

## 🔄 INTEGRAÇÃO - FLUXO COMPLETO

### Ciclo de Vida de um Agendamento

```javascript
// Integração completa do fluxo

// 1. Cliente cria agendamento
async function createAppointment(appointmentData) {
  const { data: appointment, error } = await supabase
    .from('appointments')
    .insert([appointmentData])
    .select()
    .single();
  
  if (error) throw error;
  
  // 2. Enviar confirmação por email (se habilitado)
  await sendAppointmentReceipt(
    appointment.client.email,
    appointment
  );
  
  // 3. Enviar mensagem WhatsApp
  await sendAppointmentConfirmation(appointment.id);
  
  // 4. Criar notificação em app
  await supabase.from('notifications').insert({
    organization_id: appointment.organization_id,
    type: 'appointment_created',
    title: 'Novo Agendamento',
    channel: 'in_app'
  });
  
  return appointment;
}

// 2. Agendamento é confirmado
async function confirmAppointment(appointmentId) {
  await supabase.rpc('confirm_appointment', { p_appointment_id: appointmentId });
  
  // Enviar confirmação WhatsApp
  await sendAppointmentConfirmation(appointmentId);
  
  // Agendar lembrete para 24h antes
  scheduleReminder(appointmentId, 24);
}

// 3. Agendamento é completado
async function completeAppointment(appointmentId, paymentData) {
  const result = await supabase.rpc('complete_appointment', {
    p_appointment_id: appointmentId,
    p_payment_method: paymentData.method,
    p_amount: paymentData.amount
  });
  
  // Recalcular métricas
  const appointment = await supabase
    .from('appointments')
    .select('*, organizations(id)')
    .eq('id', appointmentId)
    .single();
  
  await supabase.rpc('calculate_monthly_metrics', {
    p_org_id: appointment.organizations.id,
    p_month: new Date()
  });
  
  // Enviar recibo
  // await sendAppointmentReceipt(...)
}

// 4. Enviar lembrete 24h antes
async function scheduleReminder(appointmentId, hoursBeforeAppointment) {
  const { data: appointment } = await supabase
    .from('appointments')
    .select('start_time')
    .eq('id', appointmentId)
    .single();
  
  const reminderTime = new Date(appointment.start_time).getTime() - (hoursBeforeAppointment * 60 * 60 * 1000);
  
  // Usar cron job ou Supabase Functions
  setTimeout(async () => {
    await sendAppointmentReminder(appointmentId);
  }, reminderTime - Date.now());
}
```

