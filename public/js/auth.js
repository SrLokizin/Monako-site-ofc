// public/js/auth.js
import { supabase, getCurrentUser } from './db.js';
import { logger } from './logger.js';

export const auth = {
  async login(email, password) {
    try {
      logger.info('login_attempt', { email });

      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) throw error;

      logger.info('login_success', { email, userId: data.user.id });
      return { user: data.user, session: data.session };
    } catch (error) {
      logger.error('login_failed', error);
      throw new Error(error.message || 'Erro ao fazer login. Verifique suas credenciais.');
    }
  },

  async register(email, password, fullName) {
    try {
      logger.info('register_attempt', { email });

      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { full_name: fullName },
        },
      });

      if (error) throw error;

      logger.info('register_success', { email, userId: data.user.id });
      return { user: data.user, session: data.session };
    } catch (error) {
      logger.error('register_failed', error);
      throw new Error(error.message || 'Erro ao criar conta.');
    }
  },

  async logout() {
    try {
      logger.info('logout_attempt');

      const { error } = await supabase.auth.signOut();
      if (error) throw error;

      logger.info('logout_success');
    } catch (error) {
      logger.error('logout_failed', error);
      throw new Error('Erro ao fazer logout.');
    }
  },

  async resetPassword(email) {
    try {
      logger.info('reset_password_attempt', { email });

      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${import.meta.env.VITE_APP_URL}/reset-password`,
      });

      if (error) throw error;

      logger.info('reset_password_sent', { email });
      return { success: true };
    } catch (error) {
      logger.error('reset_password_failed', error);
      throw new Error('Erro ao enviar email de reset de senha.');
    }
  },

  async updatePassword(newPassword) {
    try {
      logger.info('password_update_attempt');

      const { error } = await supabase.auth.updateUser({
        password: newPassword,
      });

      if (error) throw error;

      logger.info('password_updated');
      return { success: true };
    } catch (error) {
      logger.error('password_update_failed', error);
      throw new Error('Erro ao atualizar senha.');
    }
  },

  async updateProfile(updates) {
    try {
      const user = await getCurrentUser();

      const { data, error } = await supabase
        .from('profiles')
        .update(updates)
        .eq('id', user.id)
        .select()
        .single();

      if (error) throw error;

      logger.info('profile_updated');
      return data;
    } catch (error) {
      logger.error('profile_update_failed', error);
      throw new Error('Erro ao atualizar perfil.');
    }
  },

  onAuthStateChange(callback) {
    return supabase.auth.onAuthStateChange((event, session) => {
      logger.debug('auth_state_change', { event, user: session?.user?.email });
      callback(event, session);
    });
  },

  async getSession() {
    const { data: { session }, error } = await supabase.auth.getSession();
    if (error) throw error;
    return session;
  },
};

export default auth;
