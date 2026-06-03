// public/js/dashboard-init.js
/**
 * Dashboard Initialization
 * Conecta todos os módulos ao HTML existente
 */

import auth from './auth.js';
import { clients } from './clients.js';
import { services } from './services.js';
import { staff } from './staff.js';
import { schedule } from './schedule.js';
import { notifications } from './notifications.js';
import { realtime } from './realtime.js';
import { crm } from './crm.js';
import { reports } from './reports.js';
import { logger } from './logger.js';

// Exportar globalmente para uso no HTML
window.Monako = {
  auth,
  clients,
  services,
  staff,
  schedule,
  notifications,
  realtime,
  crm,
  reports,
  logger,
};

logger.info('dashboard_initialized', { modules: Object.keys(window.Monako) });

// ============================================
// AUTO-INITIALIZE
// ============================================
async function initializeDashboard() {
  try {
    logger.info('initializing_dashboard');

    // 1. Check authentication
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      logger.warn('user_not_authenticated');
      window.location.href = '/login';
      return;
    }

    logger.info('user_authenticated', { email: user.email });

    // 2. Load user profile
    const profile = await getCurrentProfile();
    logger.info('profile_loaded', { profile });

    // 3. Setup realtime subscriptions
    const orgId = await getOrganizationId();
    realtime.subscribeToClients((payload) => {
      logger.debug('clients_realtime_update', payload);
      document.dispatchEvent(new CustomEvent('clients-updated', { detail: payload }));
    });

    realtime.subscribeToAppointments((payload) => {
      logger.debug('appointments_realtime_update', payload);
      document.dispatchEvent(new CustomEvent('appointments-updated', { detail: payload }));
    });

    realtime.subscribeToNotifications((notification) => {
      logger.debug('notification_received', notification);
      notifications.show(notification.message, 'info', 5000);
      document.dispatchEvent(new CustomEvent('notification-received', { detail: notification }));
    });

    // 4. Setup event listeners
    setupEventListeners();

    // 5. Update header with user info
    updateUserHeader(profile);

    logger.info('dashboard_ready');
  } catch (error) {
    logger.error('initialization_failed', error);
    notifications.show('Erro ao carregar dashboard', 'error');
  }
}

function setupEventListeners() {
  // Client form submission
  const clientForm = document.getElementById('client-form');
  if (clientForm) {
    clientForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const formData = new FormData(clientForm);
      const data = Object.fromEntries(formData);

      try {
        await clients.create(data);
        notifications.show('Cliente criado com sucesso!', 'success');
        clientForm.reset();
        document.dispatchEvent(new Event('clients-refresh'));
      } catch (error) {
        notifications.show('Erro ao criar cliente', 'error');
      }
    });
  }

  // Appointment form submission
  const appointmentForm = document.getElementById('appointment-form');
  if (appointmentForm) {
    appointmentForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const formData = new FormData(appointmentForm);
      const data = Object.fromEntries(formData);
      data.start_time = new Date(data.start_date + 'T' + data.start_time).toISOString();
      data.end_time = new Date(data.end_date + 'T' + data.end_time).toISOString();

      try {
        await schedule.create(data);
        notifications.show('Agendamento criado com sucesso!', 'success');
        appointmentForm.reset();
        document.dispatchEvent(new Event('appointments-refresh'));
      } catch (error) {
        notifications.show(error.message, 'error');
      }
    });
  }

  // Logout button
  const logoutBtn = document.getElementById('logout-btn');
  if (logoutBtn) {
    logoutBtn.addEventListener('click', async () => {
      try {
        await auth.logout();
        window.location.href = '/login';
      } catch (error) {
        notifications.show('Erro ao fazer logout', 'error');
      }
    });
  }
}

function updateUserHeader(profile) {
  const userNameEl = document.getElementById('user-name');
  const userRoleEl = document.getElementById('user-role');
  const userAvatarEl = document.getElementById('user-avatar');

  if (userNameEl) userNameEl.textContent = profile.full_name || profile.email;
  if (userRoleEl) userRoleEl.textContent = profile.role || 'Usuário';
  if (userAvatarEl) {
    userAvatarEl.textContent = (profile.full_name || profile.email)
      .split(' ')
      .map((n) => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
  }
}

// Listeners for data updates
document.addEventListener('clients-refresh', async () => {
  try {
    const { data } = await clients.list();
    const clientsList = document.getElementById('clients-tbody');
    if (clientsList) {
      clientsList.innerHTML = data
        .map(
          (client) => `
        <tr>
          <td>${client.name}</td>
          <td>${client.phone || '-'}</td>
          <td>${client.email || '-'}</td>
          <td>${client.total_visits}</td>
          <td>R$ ${(client.total_spent || 0).toFixed(2)}</td>
          <td>
            <button onclick="Monako.editClient('${client.id}')" class="btn-sm">Editar</button>
            <button onclick="Monako.deleteClient('${client.id}')" class="btn-sm btn-danger">Deletar</button>
          </td>
        </tr>
      `
        )
        .join('');
    }
  } catch (error) {
    logger.error('refresh_clients_failed', error);
  }
});

document.addEventListener('appointments-refresh', async () => {
  try {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const nextWeek = new Date(tomorrow);
    nextWeek.setDate(nextWeek.getDate() + 7);

    const { data } = await schedule.list({
      startDate: tomorrow,
      endDate: nextWeek,
    });

    const appointmentsList = document.getElementById('appointments-tbody');
    if (appointmentsList) {
      appointmentsList.innerHTML = data
        .map(
          (appt) => `
        <tr>
          <td>${appt.clients.name}</td>
          <td>${appt.services.name}</td>
          <td>${appt.staff_members.name}</td>
          <td>${new Date(appt.start_time).toLocaleString('pt-BR')}</td>
          <td><span class="badge-${appt.status}">${appt.status}</span></td>
        </tr>
      `
        )
        .join('');
    }
  } catch (error) {
    logger.error('refresh_appointments_failed', error);
  }
});

// Inicializar ao carregar página
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initializeDashboard);
} else {
  initializeDashboard();
}
