// public/js/logger.js

class Logger {
  constructor() {
    this.isDev = import.meta.env.DEV;
    this.logs = [];
  }

  info(action, data = {}) {
    const entry = { level: 'info', action, data, timestamp: new Date() };
    console.log(`[INFO] ${action}`, data);
    this.logs.push(entry);
    this._sendIfProd('info', action, data);
  }

  error(action, error) {
    const entry = { level: 'error', action, error: error?.message || error, timestamp: new Date() };
    console.error(`[ERROR] ${action}`, error);
    this.logs.push(entry);
    this._sendIfProd('error', action, error?.message || error);
  }

  warn(action, data = {}) {
    const entry = { level: 'warn', action, data, timestamp: new Date() };
    console.warn(`[WARN] ${action}`, data);
    this.logs.push(entry);
    this._sendIfProd('warn', action, data);
  }

  debug(action, data = {}) {
    if (this.isDev) {
      console.debug(`[DEBUG] ${action}`, data);
      this.logs.push({ level: 'debug', action, data, timestamp: new Date() });
    }
  }

  async _sendIfProd(level, action, data) {
    if (!this.isDev && import.meta.env.VITE_API_URL) {
      try {
        await fetch(`${import.meta.env.VITE_API_URL}/api/logs`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ level, action, data, timestamp: new Date() }),
        });
      } catch (e) {
        // Falhar silenciosamente
      }
    }
  }

  getLogs(limit = 100) {
    return this.logs.slice(-limit);
  }
}

export const logger = new Logger();
export default logger;
