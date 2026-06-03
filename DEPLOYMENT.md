# DEPLOYMENT & INFRAESTRUTURA

## 🚀 DEPLOY EM VERCEL

### Setup Inicial

```bash
# 1. Login em Vercel
vercel login

# 2. Deploy do projeto
vercel deploy --prod

# 3. Configurar variáveis de ambiente
vercel env add VITE_SUPABASE_URL
vercel env add VITE_SUPABASE_ANON_KEY
vercel env add VITE_ASAAS_API_KEY
vercel env add VITE_RESEND_API_KEY
vercel env add VITE_WHATSAPP_WEBHOOK_TOKEN
```

### Arquivo `.env.production`

```env
# Supabase
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...

# APIs
VITE_ASAAS_API_KEY=secret_xxx
VITE_RESEND_API_KEY=re_xxx
VITE_WHATSAPP_BUSINESS_ACCOUNT_ID=xxx
VITE_WHATSAPP_WEBHOOK_TOKEN=xxx

# App URLs
VITE_APP_URL=https://monako.com.br
VITE_API_URL=https://api.monako.com.br
```

### Configuração Vercel (`vercel.json`)

```json
{
  "buildCommand": "npm run build",
  "outputDirectory": "dist",
  "framework": "other",
  "regions": ["sao1"],
  "functions": {
    "api/**/*.js": {
      "runtime": "nodejs20.x"
    }
  },
  "rewrites": [
    {
      "source": "/api/(.*)",
      "destination": "/api/$1"
    },
    {
      "source": "/(.*)",
      "destination": "/index.html"
    }
  ]
}
```

---

## 🗄️ SUPABASE SETUP

### 1. Criar Projeto

```bash
# Install Supabase CLI
npm install -g supabase

# Login
supabase login

# Create project
supabase projects create --project-name monako

# Link to local
supabase link --project-id <project-id>
```

### 2. Inicializar BD

```bash
# Pull schema inicial
supabase db pull

# Executar migrations
supabase migration up

# Seed data
supabase db seed
```

### 3. Configurar Storage Buckets

```javascript
// src/js/storage-setup.js
const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(URL, KEY);

async function setupStorageBuckets() {
  const buckets = [
    { name: 'clients', public: false },
    { name: 'staff', public: false },
    { name: 'services', public: false },
    { name: 'documents', public: false },
  ];

  for (const bucket of buckets) {
    await supabase.storage.createBucket(bucket.name, { public: bucket.public });
  }
}
```

### 4. Configurar Auth

- Habilitar Email/Password
- Configurar SMTP para emails de reset
- Configurar OAuth (Google, Apple) opcional
- Configurar reCAPTCHA

---

## 📊 MONITORING & OBSERVABILITY

### Sentry para Error Tracking

```javascript
// public/js/utils.js
import * as Sentry from "@sentry/browser";

Sentry.init({
  dsn: import.meta.env.VITE_SENTRY_DSN,
  environment: import.meta.env.MODE,
  tracesSampleRate: 1.0,
  integrations: [
    new Sentry.Replay({
      maskAllText: true,
      blockAllMedia: true,
    }),
  ],
});

// Capturar errors
window.addEventListener('error', (error) => {
  Sentry.captureException(error);
});
```

### Logging Estruturado

```javascript
// public/js/logger.js
export const logger = {
  info: (action, data) => {
    console.log(`[INFO] ${action}`, data);
    logToService('info', action, data);
  },
  
  error: (action, error) => {
    console.error(`[ERROR] ${action}`, error);
    logToService('error', action, error);
  },
  
  warn: (action, data) => {
    console.warn(`[WARN] ${action}`, data);
    logToService('warn', action, data);
  }
};

async function logToService(level, action, data) {
  if (import.meta.env.PROD) {
    await fetch('/api/logs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ level, action, data, timestamp: new Date() })
    });
  }
}
```

### Performance Monitoring

```javascript
// public/js/performance.js
export function measurePerformance(name, fn) {
  const start = performance.now();
  const result = fn();
  const duration = performance.now() - start;
  
  if (duration > 500) {
    console.warn(`Slow operation: ${name} took ${duration.toFixed(2)}ms`);
  }
  
  return result;
}

// Usage
const clients = await measurePerformance('fetch_clients', () => 
  db.getClients(orgId)
);
```

---

## 🔐 SECURITY CHECKLIST

### Pre-Launch

- [ ] Todas as senhas em `.env` (nunca no código)
- [ ] HTTPS ativo
- [ ] CORS configurado corretamente
- [ ] Rate limiting ativo
- [ ] RLS policies testadas
- [ ] Input validation em frontend e backend
- [ ] SQL injection prevenido (usar parameterized queries)
- [ ] XSS prevenido (escaping, CSP headers)
- [ ] CSRF tokens implementados
- [ ] Auth tokens com expiration
- [ ] Password hashing (Supabase faz automaticamente)
- [ ] 2FA opcional (implementar depois)
- [ ] Audit logs ativados
- [ ] Sensible data não logada
- [ ] Backup automático ativado

### Configurar Headers de Segurança

```javascript
// vercel.json ou server middleware
"headers": [
  {
    "source": "/(.*)",
    "headers": [
      { "key": "X-Content-Type-Options", "value": "nosniff" },
      { "key": "X-Frame-Options", "value": "DENY" },
      { "key": "X-XSS-Protection", "value": "1; mode=block" },
      { "key": "Referrer-Policy", "value": "strict-origin-when-cross-origin" }
    ]
  }
]
```

---

## 📈 ESCALABILIDADE

### Otimizações Necessárias

1. **Database**
   - Connection pooling (Supabase cuida)
   - Índices criados (feito no schema)
   - Replicação de read (Supabase Pro+)

2. **Frontend**
   - Lazy load de componentes
   - Infinite scroll em listas grandes
   - Caching com Service Workers
   - Compression de imagens

3. **Backend**
   - CDN para assets (Vercel cuida)
   - Caching de queries
   - Rate limiting por IP/user
   - Compression

### Comandos para Otimizar

```bash
# Build otimizado
npm run build

# Minify
npm install --save-dev terser

# Compress images
npm install --save-dev imagemin-cli
```

---

## 💾 BACKUP & DISASTER RECOVERY

### Backup Automático

```bash
# Supabase faz backups automáticos
# Configurar em: Project Settings > Backups > Daily

# Backup manual
supabase db dump --local > backup.sql

# Restore
supabase db restore backup.sql
```

### Disaster Recovery Plan

1. **RTO (Recovery Time Objective):** 1 hora
2. **RPO (Recovery Point Objective):** 24 horas
3. **Process:**
   - Detectar problema
   - Restaurar backup
   - Validar dados
   - Comunicar usuários

---

## 📊 TELEMETRY & ANALYTICS

### PostHog Setup

```javascript
// public/js/analytics.js
import PostHog from 'posthog-js'

PostHog.init(import.meta.env.VITE_POSTHOG_KEY, {
  api_host: import.meta.env.VITE_POSTHOG_HOST,
  person_profiles: 'identified_only',
})

// Track events
export function trackEvent(event, properties = {}) {
  PostHog.capture(event, properties)
}

// Identify user
export function identifyUser(userId, properties) {
  PostHog.identify(userId, properties)
}

// Usage
trackEvent('appointment_created', {
  service_id: serviceId,
  staff_id: staffId,
  duration: duration
})
```

### Eventos Importantes para Rastrear

```javascript
// User journey
trackEvent('signup', { plan: 'starter' })
trackEvent('login')
trackEvent('first_client_created')
trackEvent('first_appointment_created')
trackEvent('payment_successful', { amount: 99 })

// Feature usage
trackEvent('schedule_viewed')
trackEvent('client_searched', { term: term, result_count: count })
trackEvent('report_generated', { report_type: type })

// Errors
trackEvent('error_occurred', { 
  component: 'schedule',
  error_message: message 
})
```

---

## 🚨 RUNBOOK - TROUBLESHOOTING

### Problema: Aplicação não carrega

```bash
# 1. Verificar logs em Vercel
vercel logs

# 2. Verificar status do Supabase
curl https://api.supabase.co/status

# 3. Verificar variáveis de ambiente
vercel env list

# 4. Redeploy
vercel deploy --prod
```

### Problema: Banco de dados lento

```bash
# 1. Analisar queries lentas
SELECT * FROM pg_stat_statements 
ORDER BY total_exec_time DESC 
LIMIT 10;

# 2. Criar índices faltantes
CREATE INDEX idx_appointments_staff ON appointments(staff_id, start_time);

# 3. Vacuum tabelas grandes
VACUUM ANALYZE appointments;
```

### Problema: Usuário não consegue fazer login

```bash
# 1. Verificar email confirmado
SELECT email, email_confirmed_at FROM auth.users WHERE email = 'user@example.com';

# 2. Verificar se usuário existe
SELECT * FROM profiles WHERE email = 'user@example.com';

# 3. Resetar senha
-- Manual no Supabase dashboard
```

### Problema: Agendamento não sincroniza

```bash
# 1. Verificar RLS policies
SELECT * FROM pg_policies WHERE tablename = 'appointments';

# 2. Testar acesso do usuário
SELECT * FROM appointments 
WHERE organization_id = 'org-id' 
LIMIT 1;

# 3. Verificar Realtime subscriptions
-- Verificar em browser DevTools > Network > WS
```

---

## 📋 PRÉ-LAUNCH CHECKLIST

### 72h Antes do Launch

- [ ] Todos os testes passando
- [ ] Staging foi testado end-to-end
- [ ] Performance aceitável
- [ ] Security audit realizado
- [ ] Backup testado
- [ ] Monitoring configurado
- [ ] Runbook pronto
- [ ] On-call rotation configurado
- [ ] Escalation path definido
- [ ] Communication plan pronto

### 24h Antes

- [ ] Database backup
- [ ] Staging final test
- [ ] Team briefing
- [ ] Customer communication pronta
- [ ] Rollback plan documentado

### Go Live!

- [ ] Deploy em produção
- [ ] Verificar logs
- [ ] Testar fluxo crítico
- [ ] Monitore por 4 horas
- [ ] Responda a issues
- [ ] Celebre! 🎉

---

## 📞 SUPPORT & ESCALATION

### Escalation Matrix

| Severidade | Response Time | Escalation |
|-----------|---------------|-----------|
| Critical (Sistema Down) | 15 min | CEO + CTO |
| High (Feature Broken) | 1 hour | Tech Lead |
| Medium (Performance) | 4 hours | Dev Team |
| Low (UX Issue) | 1 day | Product |

### Contatos de Emergência

```json
{
  "on_call": "Bruno",
  "backup": "Dev Team",
  "supabase_support": "support@supabase.io",
  "asaas_support": "+55 11 3000-0000",
  "whatsapp_support": "api-support@meta.com"
}
```

