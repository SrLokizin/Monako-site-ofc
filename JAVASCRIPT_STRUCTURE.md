# JAVASCRIPT - ESTRUTURA COMPLETA

## 📁 Estrutura de Arquivos

```
public/js/
├── config.js               # Constantes e configuração
├── auth.js                 # Autenticação Supabase
├── db.js                   # Cliente Supabase
├── api.js                  # Chamadas API centralizadas
├── utils.js                # Funções auxiliares
├── logger.js               # Sistema de logging
├── clients.js              # Módulo de clientes
├── services.js             # Módulo de serviços
├── staff.js                # Módulo de equipe
├── schedule.js             # Módulo de agendamentos
├── calendar.js             # Lógica de calendário
├── crm.js                  # Módulo de CRM
├── reports.js              # Módulo de relatórios
├── billing.js              # Integração Asaas
├── whatsapp.js             # Integração WhatsApp
├── email.js                # Integração Resend
├── notifications.js        # Sistema de notificações
├── realtime.js             # Supabase Realtime
├── storage.js              # Upload de arquivos
├── charts.js               # Gráficos
└── dashboard.js            # Orquestrador principal
```

---

## 🔧 ESQUELETOS DE ARQUIVOS

### 1. config.js

```javascript
// public/js/config.js

export const CONFIG = {
  // Supabase
  SUPABASE_URL: import.meta.env.VITE_SUPABASE_URL,
  SUPABASE_KEY: import.meta.env.VITE_SUPABASE_ANON_KEY,
  
  // APIs
  ASAAS_URL: 'https://api.asaas.com/v3',
  WHATSAPP_API_URL: 'https://graph.instagram.com/v18.0',
  RESEND_URL: 'https://api.resend.com',
  
  // App
  APP_URL: import.meta.env.VITE_APP_URL || 'http://localhost:5173',
  API_URL: import.meta.env.VITE_API_URL || 'http://localhost:5173',
  
  // Features
  FEATURES: {
    WHATSAPP: true,
    EMAILS: true,
    REPORTS: true,
    ANALYTICS: true,
  },
  
  // Pagination
  ITEMS_PER_PAGE: 20,
  
  // Timeouts
  REQUEST_TIMEOUT: 30000,
  
  // Status
  STATUS: {
    APPOINTMENT: ['scheduled', 'confirmed', 'completed', 'cancelled', 'no_show'],
    PAYMENT: ['pending', 'paid', 'partial', 'refunded'],
    SUBSCRIPTION: ['active', 'past_due', 'cancelled', 'paused'],
  },
};
```

### 2. db.js

```javascript
// public/js/db.js
import { createClient } from '@supabase/supabase-js';
import { CONFIG } from './config';
import { logger } from './logger';

export const supabase = createClient(
  CONFIG.SUPABASE_URL,
  CONFIG.SUPABASE_KEY
);

// Helper functions
export async function getOrganizationId() {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');
  
  const { data: profile } = await supabase
    .from('profiles')
    .select('organization_id')
    .eq('id', user.id)
    .single();
  
  return profile?.organization_id;
}

export async function getCurrentUser() {
  const { data: { user } } = await supabase.auth.getUser();
  return user;
}

// Query helpers
export async function withOrgId(query) {
  const orgId = await getOrganizationId();
  return query.eq('organization_id', orgId);
}

// Error handling
export function handleQueryError(error, context) {
  logger.error(`Database error in ${context}`, error);
  
  if (error.code === 'PGRST116') {
    throw new Error('Acesso negado. Você não tem permissão para esta operação.');
  }
  
  if (error.message.includes('violates unique')) {
    throw new Error('Este registro já existe.');
  }
  
  throw error;
}
```

### 3. auth.js

```javascript
// public/js/auth.js
import { supabase } from './db';
import { logger } from './logger';

export const auth = {
  async login(email, password) {
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      
      if (error) throw error;
      
      logger.info('login_success', { email });
      return data.user;
    } catch (error) {
      logger.error('login_failed', error);
      throw error;
    }
  },
  
  async register(email, password, fullName) {
    try {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { full_name: fullName },
        },
      });
      
      if (error) throw error;
      
      logger.info('register_success', { email });
      return data.user;
    } catch (error) {
      logger.error('register_failed', error);
      throw error;
    }
  },
  
  async logout() {
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      
      logger.info('logout_success');
    } catch (error) {
      logger.error('logout_failed', error);
      throw error;
    }
  },
  
  async resetPassword(email) {
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${import.meta.env.VITE_APP_URL}/reset-password`,
      });
      
      if (error) throw error;
      
      logger.info('reset_password_sent', { email });
    } catch (error) {
      logger.error('reset_password_failed', error);
      throw error;
    }
  },
  
  async updatePassword(newPassword) {
    try {
      const { error } = await supabase.auth.updateUser({
        password: newPassword,
      });
      
      if (error) throw error;
      
      logger.info('password_updated');
    } catch (error) {
      logger.error('password_update_failed', error);
      throw error;
    }
  },
  
  onAuthStateChange(callback) {
    return supabase.auth.onAuthStateChange(callback);
  },
};
```

### 4. clients.js

```javascript
// public/js/clients.js
import { supabase, getOrganizationId, handleQueryError, withOrgId } from './db';
import { logger } from './logger';
import { api } from './api';

export const clients = {
  async create(clientData) {
    try {
      const orgId = await getOrganizationId();
      
      const { data, error } = await supabase
        .from('clients')
        .insert([{ ...clientData, organization_id: orgId }])
        .select()
        .single();
      
      if (error) throw error;
      
      logger.info('client_created', { id: data.id });
      return data;
    } catch (error) {
      handleQueryError(error, 'clients.create');
    }
  },
  
  async list(options = {}) {
    try {
      const { limit = 20, offset = 0, search = '', status = 'active' } = options;
      
      let query = supabase
        .from('clients')
        .select('*', { count: 'exact' });
      
      query = await withOrgId(query);
      
      if (status) query = query.eq('status', status);
      
      if (search) {
        query = query.or(`name.ilike.%${search}%,email.ilike.%${search}%,phone.ilike.%${search}%`);
      }
      
      const { data, error, count } = await query
        .order('created_at', { ascending: false })
        .range(offset, offset + limit - 1);
      
      if (error) throw error;
      
      return { data, total: count };
    } catch (error) {
      handleQueryError(error, 'clients.list');
    }
  },
  
  async get(id) {
    try {
      let query = supabase
        .from('clients')
        .select('*, client_history(*)')
        .eq('id', id);
      
      query = await withOrgId(query);
      
      const { data, error } = await query.single();
      
      if (error) throw error;
      
      return data;
    } catch (error) {
      handleQueryError(error, 'clients.get');
    }
  },
  
  async update(id, updates) {
    try {
      const { data, error } = await supabase
        .from('clients')
        .update(updates)
        .eq('id', id)
        .select()
        .single();
      
      if (error) throw error;
      
      logger.info('client_updated', { id });
      return data;
    } catch (error) {
      handleQueryError(error, 'clients.update');
    }
  },
  
  async delete(id) {
    try {
      const { error } = await supabase
        .from('clients')
        .delete()
        .eq('id', id);
      
      if (error) throw error;
      
      logger.info('client_deleted', { id });
    } catch (error) {
      handleQueryError(error, 'clients.delete');
    }
  },
  
  async archive(id) {
    return this.update(id, { status: 'archived' });
  },
  
  async addHistory(clientId, action, description, data = {}) {
    try {
      const orgId = await getOrganizationId();
      const { data: { user } } = await supabase.auth.getUser();
      
      const { error } = await supabase
        .from('client_history')
        .insert([{
          client_id: clientId,
          organization_id: orgId,
          action,
          description,
          data,
          created_by: user?.id,
        }]);
      
      if (error) throw error;
    } catch (error) {
      logger.error('Failed to add client history', error);
    }
  },
};
```

### 5. schedule.js

```javascript
// public/js/schedule.js
import { supabase, getOrganizationId, handleQueryError, withOrgId } from './db';
import { logger } from './logger';

export const schedule = {
  async create(appointmentData) {
    try {
      const orgId = await getOrganizationId();
      
      // Validar conflito
      await this._validateNoConflict(appointmentData, orgId);
      
      const { data, error } = await supabase
        .from('appointments')
        .insert([{
          ...appointmentData,
          organization_id: orgId,
        }])
        .select()
        .single();
      
      if (error) throw error;
      
      logger.info('appointment_created', { id: data.id });
      
      // Registrar no histórico
      await this._addHistory(data.id, 'created', 'Agendamento criado', data);
      
      return data;
    } catch (error) {
      handleQueryError(error, 'schedule.create');
    }
  },
  
  async list(options = {}) {
    try {
      const { startDate, endDate, staffId, clientId, status } = options;
      
      let query = supabase
        .from('appointments')
        .select('*, clients(*), services(*), staff_members(*)')
        .order('start_time', { ascending: true });
      
      query = await withOrgId(query);
      
      if (startDate) query = query.gte('start_time', startDate.toISOString());
      if (endDate) query = query.lte('end_time', endDate.toISOString());
      if (staffId) query = query.eq('staff_id', staffId);
      if (clientId) query = query.eq('client_id', clientId);
      if (status) query = query.eq('status', status);
      
      const { data, error } = await query;
      
      if (error) throw error;
      
      return data;
    } catch (error) {
      handleQueryError(error, 'schedule.list');
    }
  },
  
  async update(id, updates) {
    try {
      // Validar novo horário se mudou
      if (updates.start_time || updates.end_time) {
        const { data: current } = await supabase
          .from('appointments')
          .select('*')
          .eq('id', id)
          .single();
        
        const newData = { ...current, ...updates };
        await this._validateNoConflict(newData, current.organization_id);
      }
      
      const { data, error } = await supabase
        .from('appointments')
        .update(updates)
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
    return this.update(id, { status: 'confirmed' });
  },
  
  async cancel(id, reason = '') {
    return this.update(id, { status: 'cancelled', notes: reason });
  },
  
  async complete(id, paymentData) {
    try {
      // Usar função Supabase
      const { data, error } = await supabase
        .rpc('complete_appointment', {
          p_appointment_id: id,
          p_payment_method: paymentData.method,
          p_amount: paymentData.amount,
        });
      
      if (error) throw error;
      
      logger.info('appointment_completed', { id });
      return data;
    } catch (error) {
      handleQueryError(error, 'schedule.complete');
    }
  },
  
  async _validateNoConflict(appointmentData, orgId) {
    const { data: conflicts, error } = await supabase
      .from('appointments')
      .select('id')
      .eq('organization_id', orgId)
      .eq('staff_id', appointmentData.staff_id)
      .neq('status', 'cancelled')
      .overlaps('start_time', appointmentData.start_time, appointmentData.end_time);
    
    if (error) throw error;
    if (conflicts.length > 0) {
      throw new Error('Horário não disponível. Profissional já possui outro agendamento nesse período.');
    }
  },
  
  async _addHistory(appointmentId, action, description, data) {
    try {
      const orgId = await getOrganizationId();
      const { data: { user } } = await supabase.auth.getUser();
      
      await supabase.from('appointment_history').insert([{
        appointment_id: appointmentId,
        action,
        organization_id: orgId,
        new_data: data,
        changed_by: user?.id,
      }]);
    } catch (error) {
      logger.error('Failed to add appointment history', error);
    }
  },
};
```

### 6. notifications.js

```javascript
// public/js/notifications.js
import { supabase, getOrganizationId } from './db';
import { logger } from './logger';

export const notifications = {
  // Realtime listener
  subscribe(organizationId, callback) {
    return supabase
      .channel(`notifications:${organizationId}`)
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'notifications',
        filter: `organization_id=eq.${organizationId}`,
      }, (payload) => {
        callback(payload.new);
      })
      .subscribe();
  },
  
  // Toast notification
  show(message, type = 'info', duration = 3000) {
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.textContent = message;
    document.body.appendChild(toast);
    
    toast.style.animation = 'slideIn 0.3s ease';
    
    setTimeout(() => {
      toast.style.animation = 'slideOut 0.3s ease';
      setTimeout(() => toast.remove(), 300);
    }, duration);
  },
  
  // Create in-app notification
  async create(data) {
    try {
      const { error } = await supabase
        .from('notifications')
        .insert([data]);
      
      if (error) throw error;
    } catch (error) {
      logger.error('Failed to create notification', error);
    }
  },
  
  // List notifications
  async list(options = {}) {
    try {
      const { limit = 20, unreadOnly = false } = options;
      const { data: { user } } = await supabase.auth.getUser();
      
      let query = supabase
        .from('notifications')
        .select('*')
        .eq('recipient_id', user.id)
        .order('created_at', { ascending: false })
        .limit(limit);
      
      if (unreadOnly) {
        query = query.is('read_at', null);
      }
      
      const { data, error } = await query;
      
      if (error) throw error;
      return data;
    } catch (error) {
      logger.error('Failed to list notifications', error);
      return [];
    }
  },
  
  // Mark as read
  async markRead(id) {
    try {
      const { error } = await supabase
        .from('notifications')
        .update({ read_at: new Date() })
        .eq('id', id);
      
      if (error) throw error;
    } catch (error) {
      logger.error('Failed to mark notification as read', error);
    }
  },
};
```

---

## 📍 INTEGRAÇÃO COM HTML EXISTENTE

### Exemplo: Conectar Tabela de Clientes

```html
<!-- No monako-dashboard.html -->
<div id="clients-list" class="data-table">
  <!-- Será preenchido dinamicamente -->
</div>

<script src="/js/config.js"></script>
<script src="/js/db.js"></script>
<script src="/js/logger.js"></script>
<script src="/js/clients.js"></script>
<script src="/js/dashboard.js"></script>

<script>
// public/js/dashboard.js - exemplo
import { clients } from './clients.js';
import { notifications } from './notifications.js';

async function loadClients() {
  const clientsList = document.getElementById('clients-list');
  const { data } = await clients.list();
  
  clientsList.innerHTML = data.map(client => `
    <tr class="data-table tr">
      <td>${client.name}</td>
      <td>${client.phone || '-'}</td>
      <td>${client.email || '-'}</td>
      <td>${client.total_visits}</td>
      <td>R$ ${(client.total_spent || 0).toFixed(2)}</td>
    </tr>
  `).join('');
}

// Inicializar
document.addEventListener('DOMContentLoaded', loadClients);
</script>
```

---

Continua em próxima resposta com os demais arquivos JavaScript...

