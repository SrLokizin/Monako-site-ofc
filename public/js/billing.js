// public/js/billing.js
import axios from 'axios';
import { supabase, getOrganizationId } from './db.js';
import { logger } from './logger.js';

const ASAAS_API = 'https://api.asaas.com/v3';
const ASAAS_KEY = import.meta.env.VITE_ASAAS_API_KEY;

export const billing = {
  async createCustomer(organizationData) {
    try {
      logger.info('asaas_create_customer', { name: organizationData.name });

      const response = await axios.post(
        `${ASAAS_API}/customers`,
        {
          name: organizationData.name,
          email: organizationData.email,
          phone: organizationData.phone,
          cpfCnpj: organizationData.cpf_cnpj || '',
          address: organizationData.address || '',
          addressNumber: organizationData.number || '',
          complement: organizationData.complement || '',
          city: organizationData.city || '',
          state: organizationData.state || '',
          postalCode: organizationData.postal_code || '',
          notificationDisabled: false,
        },
        { headers: { 'access_token': ASAAS_KEY } }
      );

      logger.info('asaas_customer_created', { customerId: response.data.id });
      return response.data.id;
    } catch (error) {
      logger.error('createCustomer', error);
      throw new Error('Erro ao criar cliente no Asaas');
    }
  },

  async createSubscription(customerId, planId) {
    try {
      logger.info('asaas_create_subscription', { planId });

      const plans = {
        free: { price: 0, description: 'Plano Gratuito' },
        starter: { price: 99, description: 'Plano Starter' },
        pro: { price: 299, description: 'Plano Pro' },
        business: { price: 799, description: 'Plano Business' },
      };

      if (plans[planId].price === 0) {
        return null;
      }

      const nextDueDate = new Date();
      nextDueDate.setDate(nextDueDate.getDate() + 30);

      const response = await axios.post(
        `${ASAAS_API}/subscriptions`,
        {
          customerId,
          billingType: 'MONTH',
          nextDueDate: nextDueDate.toISOString().split('T')[0],
          value: plans[planId].price,
          description: plans[planId].description,
          cycle: 'MONTHLY',
          maxPaymentAttempts: 3,
        },
        { headers: { 'access_token': ASAAS_KEY } }
      );

      const subscriptionId = response.data.id;

      // Salvar no banco
      const orgId = await getOrganizationId();
      await supabase
        .from('subscriptions')
        .insert([
          {
            organization_id: orgId,
            plan_id: planId,
            asaas_subscription_id: subscriptionId,
            status: 'active',
            current_period_start: new Date().toISOString().split('T')[0],
            current_period_end: nextDueDate.toISOString().split('T')[0],
            price: plans[planId].price,
          },
        ]);

      logger.info('asaas_subscription_created', { subscriptionId });
      return subscriptionId;
    } catch (error) {
      logger.error('createSubscription', error);
      throw new Error('Erro ao criar assinatura');
    }
  },

  async createPixPayment(customerId, amount, description) {
    try {
      logger.info('asaas_create_pix', { amount });

      const response = await axios.post(
        `${ASAAS_API}/payments`,
        {
          customerId,
          billingType: 'PIX',
          value: amount,
          description,
          dueDate: new Date().toISOString().split('T')[0],
          notificationDisabled: false,
        },
        { headers: { 'access_token': ASAAS_KEY } }
      );

      logger.info('asaas_pix_created', { paymentId: response.data.id });

      return {
        paymentId: response.data.id,
        qrCode: response.data.brCode,
        expiresAt: response.data.expirationDate,
      };
    } catch (error) {
      logger.error('createPixPayment', error);
      throw new Error('Erro ao criar pagamento PIX');
    }
  },

  async createCheckoutLink(customerId, amount, description) {
    try {
      logger.info('asaas_create_checkout', { amount });

      const response = await axios.post(
        `${ASAAS_API}/payments`,
        {
          customerId,
          billingType: 'CREDIT_CARD',
          value: amount,
          description,
          dueDate: new Date().toISOString().split('T')[0],
        },
        { headers: { 'access_token': ASAAS_KEY } }
      );

      logger.info('asaas_checkout_created');
      return response.data.invoiceUrl;
    } catch (error) {
      logger.error('createCheckoutLink', error);
      throw new Error('Erro ao gerar link de checkout');
    }
  },

  async getPayment(paymentId) {
    try {
      const response = await axios.get(`${ASAAS_API}/payments/${paymentId}`, {
        headers: { 'access_token': ASAAS_KEY },
      });

      return response.data;
    } catch (error) {
      logger.error('getPayment', error);
      throw new Error('Erro ao buscar pagamento');
    }
  },

  async cancelSubscription(subscriptionId) {
    try {
      logger.info('asaas_cancel_subscription');

      await axios.delete(`${ASAAS_API}/subscriptions/${subscriptionId}`, {
        headers: { 'access_token': ASAAS_KEY },
      });

      // Atualizar BD
      const orgId = await getOrganizationId();
      await supabase
        .from('subscriptions')
        .update({ status: 'cancelled', cancelled_at: new Date() })
        .eq('organization_id', orgId)
        .eq('asaas_subscription_id', subscriptionId);

      logger.info('asaas_subscription_cancelled');
    } catch (error) {
      logger.error('cancelSubscription', error);
      throw new Error('Erro ao cancelar assinatura');
    }
  },

  async createTransaction(appointmentId, amount, method, status = 'completed') {
    try {
      const orgId = await getOrganizationId();

      const { data, error } = await supabase
        .from('transactions')
        .insert([
          {
            organization_id: orgId,
            appointment_id: appointmentId,
            type: 'income',
            amount,
            method,
            status,
          },
        ])
        .select()
        .single();

      if (error) throw error;

      logger.info('transaction_created', { id: data.id });
      return data;
    } catch (error) {
      logger.error('createTransaction', error);
      throw error;
    }
  },

  async listInvoices(limit = 50) {
    try {
      const orgId = await getOrganizationId();

      const { data, error } = await supabase
        .from('invoices')
        .select('*')
        .eq('organization_id', orgId)
        .order('created_at', { ascending: false })
        .limit(limit);

      if (error) throw error;

      return data || [];
    } catch (error) {
      logger.error('listInvoices', error);
      return [];
    }
  },

  async getMetrics(month) {
    try {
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
      logger.error('getMetrics', error);
      return null;
    }
  },
};

export default billing;
