# ARQUITETURA VISUAL & FLUXOS

## 🏗️ ARQUITETURA DE SISTEMA

```
┌─────────────────────────────────────────────────────────────────────┐
│                         MONAKO SAAS                                 │
├─────────────────────────────────────────────────────────────────────┤
│                                                                     │
│  ┌──────────────┐         ┌──────────────────┐   ┌────────────┐  │
│  │   Frontend   │         │   Backend Auth   │   │ Supabase   │  │
│  │              │◄───────►│   & Webhooks     │   │            │  │
│  │ Dashboard    │         │   (Vercel Edge)  │   │ PostgreSQL │  │
│  │ HTML/CSS/JS  │         │                  │   │            │  │
│  └──────────────┘         └──────────────────┘   └────────────┘  │
│         │                          │                     ▲         │
│         │ API Calls                │ Validation          │         │
│         │ Realtime                 │ Webhooks            │         │
│         │ Auth                      │ Functions           │         │
│         └──────────────────────────┼─────────────────────┘         │
│                                   │                               │
│  ┌──────────────┐  ┌───────────┐  │  ┌───────────┐  ┌──────────┐ │
│  │  Asaas API   │  │WhatsApp   │  │  │  Resend   │  │ Storage  │ │
│  │ (Payments)   │  │ Business  │  │  │  (Email)  │  │(Supabase)│ │
│  └──────────────┘  └───────────┘  │  └───────────┘  └──────────┘ │
│         ▲                ▲          │         ▲                    │
│         │ Webhooks       │ API      │         │ Webhooks           │
│         └────────────────┼──────────┼─────────┘                    │
│                          │          │                              │
│                    ┌─────▼──────────▼──────┐                       │
│                    │   API Gateway/Auth    │                       │
│                    │   (Vercel Functions)  │                       │
│                    └──────────────────────┘                       │
│                                                                   │
└────────────────────────────────────────────────────────────────────┘
```

---

## 📊 FLUXO DE DADOS

### Fluxo 1: Criar Agendamento

```
Frontend (monako-dashboard.html)
    │
    ├─ Usuário preenche formulário
    │  └─ Validação local (date, time, etc)
    │
    ├─ Envia POST /api/appointments
    │
    ▼
Backend (API Route)
    │
    ├─ Valida autenticação
    │
    ├─ Valida RLS (org_id correto?)
    │
    ├─ Valida negócio (conflito de horário?)
    │
    ▼
Supabase Database
    │
    ├─ INSERT into appointments
    │
    ├─ Trigger RLS Policy (no duplicates)
    │
    └─ Trigger "appointment_created" webhook
    
    ▼
Supabase Functions
    │
    ├─ Roda função "complete_appointment"
    │
    ├─ Atualiza client stats
    │
    ├─ Cria transação
    │
    └─ Insere notification
    
    ▼
Frontend (Realtime)
    │
    ├─ Supabase.realtime() dispara
    │
    ├─ Atualiza calendário
    │
    ├─ Mostra toast notification
    │
    └─ Sincroniza dados
```

---

### Fluxo 2: Confirmar Agendamento via WhatsApp

```
Appointment criado
    │
    ├─ 10 min depois
    │
    ▼
Cron Job / Edge Function
    │
    ├─ Procura agendamentos não confirmados
    │
    ├─ Consulta WhatsApp config
    │
    ▼
WhatsApp Client
    │
    ├─ Template: "Confirmar Agendamento?"
    │  └─ Botões: Confirmar / Cancelar
    │
    ├─ Envia POST para WhatsApp API
    │
    ▼
Cliente recebe mensagem
    │
    ├─ Clica em "Confirmar"
    │
    ▼
WhatsApp Webhook (seu backend)
    │
    ├─ POST /api/webhooks/whatsapp
    │
    ├─ Extrai mensagem interativa
    │
    ├─ Update appointment.status = "confirmed"
    │
    ├─ Envia confirmation email
    │
    ▼
Frontend
    │
    ├─ Realtime atualiza status
    │
    └─ Dashboard reflete mudança
```

---

### Fluxo 3: Pagamento com PIX

```
Cliente faz agendamento (Plano Pro)
    │
    ├─ Appointment.price = R$ 200
    │
    ├─ Renderiza botão "Pagar com PIX"
    │
    ▼
Frontend
    │
    ├─ Clica em "Pagar"
    │
    ├─ Chama POST /api/payments/create-pix
    │
    ▼
Backend
    │
    ├─ Valida appointment
    │
    ├─ Cria payment em Asaas
    │
    ├─ Recebe QR Code
    │
    ├─ Renderiza QR Code
    │
    ▼
Cliente
    │
    ├─ Escaneia com banco
    │
    ├─ Transfere R$ 200
    │
    ▼
Asaas Webhook
    │
    ├─ POST /api/webhooks/asaas
    │
    ├─ Evento: "payment_received"
    │
    ├─ Update appointment.payment_status = "paid"
    │
    ├─ Update transactions
    │
    ├─ Create receipt
    │
    ├─ Send email
    │
    ▼
Frontend
    │
    ├─ Realtime atualiza
    │
    ├─ Mostra "Pagamento Confirmado ✅"
    │
    └─ Agenda lembrete
```

---

## 🔄 CICLO DE VIDA DO AGENDAMENTO

```
ESTADO: scheduled (criado)
    │
    ├─ Cliente pode confirmar via WhatsApp
    ├─ Dashboard mostra "Agendado"
    ├─ Lembrete automático 24h antes
    │
    ▼
ESTADO: confirmed (confirmado)
    │
    ├─ Email enviado
    ├─ WhatsApp enviado
    ├─ Dashboard mostra "Confirmado" (verde)
    ├─ Pode reagendar
    ├─ Pode cancelar
    │
    ▼
ESTADO: completed (concluído)
    │
    ├─ Profissional marca como feito
    ├─ Transação registrada
    ├─ Cliente recebe recibo
    ├─ Stats do cliente atualizado
    ├─ CRM registra na timeline
    │
    ▼
ESTADO: cancelled (cancelado)
    ├─ Cliente pode cancelar antes
    ├─ Profissional pode cancelar
    ├─ Reembolso processado (se pagou)
    ├─ Notificação enviada
    │
    ▼
ESTADO: no_show (não compareceu)
    │
    ├─ Profissional marca como no-show
    ├─ Não gera reembolso
    ├─ Aparece em relatório
    └─ CRM registra falta
```

---

## 🗂️ ESTRUTURA DE DADOS

### Relationships (ERD Simplificado)

```
organizations (1)
    ├─► (N) organization_users
    ├─► (N) clients
    ├─► (N) services
    ├─► (N) staff_members
    │    ├─► (N) staff_working_hours
    │    ├─► (N) staff_services
    │    └─► (N) staff_availability
    ├─► (N) appointments
    │    ├─► (1) clients
    │    ├─► (1) services
    │    ├─► (1) staff_members
    │    └─► (N) appointment_history
    ├─► (N) transactions
    ├─► (N) notifications
    ├─► (N) subscriptions
    └─► (N) invoices
```

---

## 🔐 ROW LEVEL SECURITY (RLS)

### Como funciona

```
User A (org_id = 123) Query:
    │
    ├─ SELECT * FROM clients
    │
    ├─ Supabase intercepts
    │
    ├─ Verifica RLS Policy:
    │  "WHERE organization_id IN (SELECT organization_id 
    │                             FROM organization_users 
    │                             WHERE user_id = auth.uid())"
    │
    ├─ Query reescrita:
    │  "SELECT * FROM clients 
    │   WHERE organization_id = 123"
    │
    ▼
Result: Apenas clientes da org 123
        Org 456 está invisível (segurança garantida)
```

---

## 📈 FLUXO DE RELATÓRIOS

```
Appointment.status = 'completed'
    │
    ├─ Trigger: appointment_history INSERT
    │
    ├─ Trigger: update client stats
    │
    ├─ Trigger: insert transaction
    │
    ├─ Daily (02:00 AM): calculate_monthly_metrics()
    │
    ▼
financial_summary atualizada
    │
    ├─ revenue: sum(transactions.amount)
    ├─ expenses: sum(expenses)
    ├─ profit: revenue - expenses
    ├─ avg_ticket: revenue / total_appointments
    ├─ total_appointments: count
    ├─ unique_clients: count(distinct client_id)
    ├─ repeat_clients: count(clients with visits > 1)
    │
    ▼
Dashboard Metrics
    │
    ├─ "Faturamento: R$ 5,000"
    ├─ "Ticket Médio: R$ 150"
    ├─ "Retenção: 65%"
    ├─ "LTV: R$ 2,100"
    └─ "CAC: R$ 300"
```

---

## 🎯 PERMISSÕES POR ROLE

```
┌───────────────┬────────────┬────────────┬──────────────┬──────────────┐
│     Role      │  Clientes  │   Agenda   │    Equipe    │   Relatórios │
├───────────────┼────────────┼────────────┼──────────────┼──────────────┤
│ Owner         │ CRUD+      │ CRUD+      │ CRUD+        │ READ+        │
│ Admin         │ CRUD       │ CRUD       │ CRUD         │ READ         │
│ Manager       │ CRUD       │ CRUD       │ READ         │ READ         │
│ Receptionist  │ CRUD       │ CRUD       │ READ         │ NONE         │
│ Professional  │ READ       │ READ+EDIT* │ READ         │ READ (own)   │
└───────────────┴────────────┴────────────┴──────────────┴──────────────┘

Legenda:
CRUD = Create, Read, Update, Delete
READ = Apenas visualizar
+ = Permissões adicionais
* = Pode editar apenas seus agendamentos
```

---

## 📱 DISPOSITIVOS SUPORTADOS

```
Desktop (1920x1080)
    │
    ├─ Sidebar completo
    ├─ Calendário 2-pane
    ├─ Tabelas scrolláveis
    ├─ 4 métricas por linha
    │
Tablet (768x1024)
    │
    ├─ Sidebar colapsável
    ├─ Calendário em abas
    ├─ Tabelas responsivas
    ├─ 2 métricas por linha
    │
Mobile (375x667)
    │
    ├─ Sidebar hamburger menu
    ├─ Calendário single-view
    ├─ Tabelas horizontal scroll
    ├─ 1 métrica por linha
    │
Preserva 100% do design
em todas as resoluções
```

---

## ✨ TIMELINE DE DADOS EM TEMPO REAL

```
User A faz ação
    │
    ├─ Frontend: updateUI() imediato
    │
    ├─ Backend: validação + BD
    │
    ├─ Supabase Realtime: broadcast para subscribers
    │
    ├─ User B (mesmo org): recebe atualização
    │
    ├─ User C (outra org): não vê nada (RLS)
    │
    ├─ Dashboard atualiza automático
    │
    └─ Sem F5 necessário!

Total: ~100-200ms
```

---

## 🚀 PERFORMANCE TARGETS

```
Métrica                  Target    Atual    Status
──────────────────────────────────────────────────
Page Load                < 2s      -        TBD
First Contentful Paint   < 1s      -        TBD
Time to Interactive      < 2.5s    -        TBD
API Response             < 500ms   -        TBD
BD Query (média)         < 100ms   -        TBD
Realtime Update          < 200ms   -        TBD
Upload Imagem            < 5s      -        TBD
Uptime                   99.9%     -        Vercel
```

---

## 📝 RESUMO TÉCNICO

| Aspecto | Tecnologia | Razão |
|---------|-----------|-------|
| Frontend | HTML/CSS/JS | Preservar design existente |
| Framework | Vanilla JS | Sem overhead, máxima performance |
| Backend | Supabase | PostgreSQL + Auth + Realtime + Storage |
| Auth | Supabase Auth | MFA, OTP, OAuth ready |
| API | HTTP REST | Simples, bem documentado |
| Webhooks | POST JSON | Asaas, WhatsApp integram assim |
| Storage | Supabase Storage | S3 compatible, pronto |
| Realtime | Supabase Realtime | PostgreSQL-based, escalável |
| Payments | Asaas | Pix, Card, Transfer |
| SMS/Chat | WhatsApp Business | 1.2B users |
| Email | Resend | 98%+ deliverability |
| Deploy | Vercel | Edge functions, auto scaling |
| Monitoring | Sentry + PostHog | Errors + Analytics |

---

## 🎯 DEFINIÇÃO DE SUCESSO

```
Dia 1  (Launch):
       ✅ Usuários podem criar conta
       ✅ Fazer login
       ✅ Ver dashboard (sem dados = OK)

Semana 1:
       ✅ Clientes persistem BD
       ✅ Agendamentos no calendário
       ✅ Multi-tenant isolado

Semana 2:
       ✅ WhatsApp envia mensagens
       ✅ Asaas processa pagamentos
       ✅ Emails são entregues

Semana 4:
       ✅ 100% das features MVP
       ✅ Sem performance issues
       ✅ Sem data leaks (RLS)
       ✅ Pronto para produção

Mês 1:
       ✅ Primeiros pagos
       ✅ NPS > 40
       ✅ Uptime 99.9%
```

Tudo pronto! 🚀

