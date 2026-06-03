# ARQUITETURA COMPLETA - MONAKO SaaS

## 📋 VISÃO GERAL

Monako é uma plataforma SaaS premium para gerenciamento de salões de beleza, barbearias, clínicas estéticas e estúdios de design.

**Stack Obrigatório:**
- Frontend: HTML/CSS/JS Vanilla (preservar 100% do design existente)
- Backend: Supabase
- Banco: PostgreSQL
- Auth: Supabase Auth
- Pagamentos: Asaas
- Mensagens: WhatsApp Business API
- Emails: Resend
- Deploy: Vercel

---

## 🏗️ ESTRUTURA DE PASTAS

```
site-monako/
├── supabase/
│   ├── migrations/
│   │   ├── 001_initial_schema.sql
│   │   ├── 002_rls_policies.sql
│   │   ├── 003_realtime_setup.sql
│   │   └── 004_functions.sql
│   ├── functions/
│   │   ├── create_organization.sql
│   │   ├── handle_subscription.sql
│   │   ├── process_appointment.sql
│   │   ├── send_whatsapp.sql
│   │   └── generate_report.sql
│   └── config.toml
├── public/
│   ├── monako-dashboard.html (preserve 100%)
│   ├── js/
│   │   ├── auth.js (Supabase Auth Client)
│   │   ├── db.js (Supabase Client)
│   │   ├── api.js (API calls)
│   │   ├── realtime.js (Supabase Realtime)
│   │   ├── storage.js (File uploads)
│   │   ├── dashboard.js (Dashboard logic)
│   │   ├── schedule.js (Scheduler logic)
│   │   ├── crm.js (CRM logic)
│   │   ├── billing.js (Asaas integration)
│   │   ├── whatsapp.js (WhatsApp integration)
│   │   ├── notifications.js (Toast/Alerts)
│   │   ├── utils.js (Helpers)
│   │   └── config.js (Constants)
│   └── styles/ (preserve existing CSS)
├── api/ (Backend endpoints if needed)
│   ├── webhooks/
│   │   ├── asaas.js
│   │   └── whatsapp.js
│   └── middleware/
│       └── auth.js
├── docs/
│   ├── DATABASE.md
│   ├── API.md
│   ├── INTEGRATION.md
│   └── DEPLOYMENT.md
└── .env.example

```

---

## 🗄️ BANCO DE DADOS - SCHEMA COMPLETO

### 1. AUTENTICAÇÃO & USUÁRIOS

```sql
-- Users (Supabase Auth)
-- Gerenciado por supabase.auth.users

-- Profiles
CREATE TABLE profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT UNIQUE NOT NULL,
  full_name TEXT,
  avatar_url TEXT,
  phone TEXT,
  role TEXT DEFAULT 'user', -- user, admin, professional
  organization_id UUID,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Organizations (Multi-tenant)
CREATE TABLE organizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  logo_url TEXT,
  website TEXT,
  email TEXT,
  phone TEXT,
  address TEXT,
  city TEXT,
  state TEXT,
  postal_code TEXT,
  country TEXT DEFAULT 'BR',
  business_type TEXT NOT NULL, -- salon, barbershop, clinic, lash, nail, studio
  owner_id UUID NOT NULL REFERENCES auth.users(id),
  subscription_status TEXT DEFAULT 'trial', -- trial, active, past_due, cancelled
  subscription_plan TEXT DEFAULT 'free', -- free, starter, pro, business
  subscription_id TEXT, -- Asaas subscription ID
  max_users INTEGER DEFAULT 5,
  max_clients INTEGER DEFAULT 500,
  storage_gb INTEGER DEFAULT 5,
  is_active BOOLEAN DEFAULT true,
  trial_ends_at TIMESTAMPTZ,
  features JSONB DEFAULT '{}',
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Organization Users (Roles & Permissions)
CREATE TABLE organization_users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL, -- owner, admin, manager, receptionist, professional
  can_manage_team BOOLEAN DEFAULT false,
  can_manage_billing BOOLEAN DEFAULT false,
  can_manage_schedule BOOLEAN DEFAULT false,
  can_manage_clients BOOLEAN DEFAULT false,
  can_view_reports BOOLEAN DEFAULT false,
  is_active BOOLEAN DEFAULT true,
  joined_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(organization_id, user_id)
);

-- Roles (Predefined)
CREATE TABLE roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id),
  name TEXT NOT NULL,
  permissions JSONB DEFAULT '{}',
  is_default BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(organization_id, name)
);
```

### 2. CLIENTES

```sql
CREATE TABLE clients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  phone TEXT,
  email TEXT,
  birth_date DATE,
  gender TEXT,
  notes TEXT,
  tags JSONB DEFAULT '[]', -- array de tags
  photo_url TEXT,
  status TEXT DEFAULT 'active', -- active, archived, blocked
  total_spent DECIMAL(10, 2) DEFAULT 0,
  total_visits INTEGER DEFAULT 0,
  last_visit_at TIMESTAMPTZ,
  lifetime_value DECIMAL(10, 2) DEFAULT 0,
  is_vip BOOLEAN DEFAULT false,
  is_recurring BOOLEAN DEFAULT false,
  preferences JSONB DEFAULT '{}',
  medical_info JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  INDEX (organization_id, status)
);

-- Client History
CREATE TABLE client_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES organizations(id),
  action TEXT NOT NULL, -- visit, payment, note, tag, archive
  description TEXT,
  data JSONB DEFAULT '{}',
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ DEFAULT now(),
  INDEX (client_id, created_at DESC)
);

-- Client Tags
CREATE TABLE client_tags (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id),
  name TEXT NOT NULL,
  color TEXT DEFAULT '#FF6D29',
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(organization_id, name)
);
```

### 3. SERVIÇOS

```sql
CREATE TABLE services (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  category TEXT, -- cabelo, unhas, cílios, estética, etc
  duration_minutes INTEGER NOT NULL DEFAULT 30,
  price DECIMAL(10, 2) NOT NULL,
  cost DECIMAL(10, 2) DEFAULT 0,
  commission_percent DECIMAL(5, 2) DEFAULT 0,
  commission_fixed DECIMAL(10, 2) DEFAULT 0,
  is_active BOOLEAN DEFAULT true,
  color_tag TEXT DEFAULT '#FF6D29',
  requires_client_confirmation BOOLEAN DEFAULT true,
  can_be_rescheduled BOOLEAN DEFAULT true,
  can_be_cancelled BOOLEAN DEFAULT true,
  notes TEXT,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  INDEX (organization_id, is_active)
);

-- Service Gallery
CREATE TABLE service_images (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  service_id UUID NOT NULL REFERENCES services(id) ON DELETE CASCADE,
  image_url TEXT NOT NULL,
  display_order INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT now()
);
```

### 4. EQUIPE / PROFISSIONAIS

```sql
CREATE TABLE staff_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id),
  name TEXT NOT NULL,
  email TEXT,
  phone TEXT,
  specialty TEXT, -- cabelo, unhas, cílios, estética
  photo_url TEXT,
  hire_date DATE,
  status TEXT DEFAULT 'active', -- active, inactive, on_leave
  role TEXT DEFAULT 'professional', -- professional, receptionist, manager, admin
  commission_percent DECIMAL(5, 2) DEFAULT 0,
  commission_fixed DECIMAL(10, 2) DEFAULT 0,
  base_salary DECIMAL(10, 2),
  break_start_time TIME,
  break_end_time TIME,
  color_tag TEXT DEFAULT '#64A0FF',
  is_available BOOLEAN DEFAULT true,
  notes TEXT,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  INDEX (organization_id, status)
);

-- Staff Working Hours
CREATE TABLE staff_working_hours (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id UUID NOT NULL REFERENCES staff_members(id) ON DELETE CASCADE,
  day_of_week INTEGER NOT NULL, -- 0=sunday, 6=saturday
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  is_working BOOLEAN DEFAULT true,
  UNIQUE(staff_id, day_of_week)
);

-- Staff Services (Which services each staff member provides)
CREATE TABLE staff_services (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id UUID NOT NULL REFERENCES staff_members(id) ON DELETE CASCADE,
  service_id UUID NOT NULL REFERENCES services(id) ON DELETE CASCADE,
  duration_minutes INTEGER, -- override default duration
  price DECIMAL(10, 2), -- override default price
  UNIQUE(staff_id, service_id)
);

-- Staff Availability/Blockers
CREATE TABLE staff_availability (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id UUID NOT NULL REFERENCES staff_members(id) ON DELETE CASCADE,
  date_from DATE NOT NULL,
  date_to DATE NOT NULL,
  time_from TIME,
  time_to TIME,
  type TEXT NOT NULL, -- vacation, sick, unavailable, break
  reason TEXT,
  is_recurring BOOLEAN DEFAULT false,
  recurrence_pattern TEXT, -- daily, weekly, monthly
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ DEFAULT now(),
  INDEX (staff_id, date_from, date_to)
);
```

### 5. AGENDAMENTOS

```sql
CREATE TABLE appointments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  client_id UUID NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  service_id UUID NOT NULL REFERENCES services(id),
  staff_id UUID NOT NULL REFERENCES staff_members(id),
  start_time TIMESTAMPTZ NOT NULL,
  end_time TIMESTAMPTZ NOT NULL,
  duration_minutes INTEGER,
  price DECIMAL(10, 2),
  status TEXT DEFAULT 'scheduled', -- scheduled, confirmed, completed, cancelled, no_show
  payment_status TEXT DEFAULT 'pending', -- pending, paid, partial, refunded
  payment_method TEXT, -- cash, card, pix, others
  payment_id TEXT, -- external payment ID
  notes TEXT,
  client_notes TEXT,
  staff_notes TEXT,
  reminder_sent BOOLEAN DEFAULT false,
  reminder_sent_at TIMESTAMPTZ,
  is_recurring BOOLEAN DEFAULT false,
  recurrence_pattern TEXT, -- weekly, biweekly, monthly
  recurrence_parent_id UUID, -- if recurring
  color_tag TEXT DEFAULT '#FF6D29',
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  INDEX (organization_id, start_time DESC),
  INDEX (client_id, start_time DESC),
  INDEX (staff_id, start_time DESC),
  INDEX (status)
);

-- Appointment History (Audit Trail)
CREATE TABLE appointment_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_id UUID NOT NULL REFERENCES appointments(id) ON DELETE CASCADE,
  action TEXT NOT NULL, -- created, rescheduled, confirmed, cancelled, completed, payment_updated
  old_data JSONB,
  new_data JSONB,
  changed_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ DEFAULT now(),
  INDEX (appointment_id, created_at DESC)
);
```

### 6. PAGAMENTOS E TRANSAÇÕES

```sql
CREATE TABLE transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  appointment_id UUID REFERENCES appointments(id),
  type TEXT NOT NULL, -- income, expense, refund, commission
  amount DECIMAL(10, 2) NOT NULL,
  method TEXT NOT NULL, -- cash, card, pix, transfer, other
  status TEXT DEFAULT 'completed', -- pending, completed, failed, refunded
  external_id TEXT, -- Asaas transaction ID
  description TEXT,
  notes TEXT,
  metadata JSONB DEFAULT '{}',
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ DEFAULT now(),
  INDEX (organization_id, created_at DESC),
  INDEX (status)
);

-- Monthly Financial Summary
CREATE TABLE financial_summary (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id),
  month DATE NOT NULL, -- first day of month
  revenue DECIMAL(10, 2) DEFAULT 0,
  expenses DECIMAL(10, 2) DEFAULT 0,
  profit DECIMAL(10, 2) DEFAULT 0,
  commission_paid DECIMAL(10, 2) DEFAULT 0,
  avg_ticket DECIMAL(10, 2) DEFAULT 0,
  total_appointments INTEGER DEFAULT 0,
  completed_appointments INTEGER DEFAULT 0,
  no_show_appointments INTEGER DEFAULT 0,
  unique_clients INTEGER DEFAULT 0,
  repeat_clients INTEGER DEFAULT 0,
  metadata JSONB DEFAULT '{}',
  calculated_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(organization_id, month)
);
```

### 7. ASSINATURA & PAGAMENTO RECORRENTE

```sql
CREATE TABLE subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id),
  plan_id TEXT NOT NULL, -- free, starter, pro, business
  asaas_subscription_id TEXT UNIQUE, -- Asaas subscription ID
  status TEXT DEFAULT 'active', -- active, past_due, cancelled, paused
  current_period_start DATE,
  current_period_end DATE,
  price DECIMAL(10, 2),
  currency TEXT DEFAULT 'BRL',
  billing_cycle TEXT DEFAULT 'monthly', -- monthly, annual
  auto_renew BOOLEAN DEFAULT true,
  next_billing_date DATE,
  cancelled_at TIMESTAMPTZ,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Subscription Plans
CREATE TABLE subscription_plans (
  id TEXT PRIMARY KEY, -- free, starter, pro, business
  name TEXT NOT NULL,
  description TEXT,
  monthly_price DECIMAL(10, 2),
  annual_price DECIMAL(10, 2),
  max_users INTEGER,
  max_clients INTEGER,
  max_staff INTEGER,
  storage_gb INTEGER,
  features JSONB DEFAULT '{}',
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Invoices
CREATE TABLE invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id),
  subscription_id UUID REFERENCES subscriptions(id),
  asaas_invoice_id TEXT UNIQUE,
  status TEXT DEFAULT 'pending', -- pending, paid, overdue, cancelled
  amount DECIMAL(10, 2) NOT NULL,
  due_date DATE,
  paid_at TIMESTAMPTZ,
  pdf_url TEXT,
  invoice_number TEXT UNIQUE,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  INDEX (organization_id, created_at DESC)
);
```

### 8. NOTIFICAÇÕES & COMUNICAÇÃO

```sql
CREATE TABLE notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id),
  recipient_id UUID REFERENCES auth.users(id),
  recipient_phone TEXT, -- para notificações via WhatsApp
  type TEXT NOT NULL, -- appointment_reminder, payment_received, appointment_confirmed, etc
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  status TEXT DEFAULT 'pending', -- pending, sent, delivered, failed, read
  channel TEXT NOT NULL, -- email, whatsapp, sms, push, in_app
  external_id TEXT, -- WhatsApp message ID, email ID, etc
  metadata JSONB DEFAULT '{}',
  scheduled_for TIMESTAMPTZ,
  sent_at TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ,
  read_at TIMESTAMPTZ,
  retry_count INTEGER DEFAULT 0,
  max_retries INTEGER DEFAULT 3,
  error_message TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  INDEX (organization_id, created_at DESC),
  INDEX (status),
  INDEX (channel)
);

-- WhatsApp Integrations
CREATE TABLE whatsapp_integrations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id),
  business_account_id TEXT NOT NULL,
  phone_number TEXT NOT NULL,
  access_token TEXT NOT NULL ENCRYPTED, -- use Supabase Vault
  status TEXT DEFAULT 'active', -- active, inactive, error
  last_checked_at TIMESTAMPTZ,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(organization_id)
);

-- Email Templates
CREATE TABLE email_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID REFERENCES organizations(id),
  type TEXT NOT NULL, -- welcome, confirmation, reminder, receipt, etc
  name TEXT NOT NULL,
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  variables JSONB DEFAULT '{}', -- placeholders like {{client_name}}
  is_active BOOLEAN DEFAULT true,
  is_default BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(organization_id, type)
);
```

### 9. STORAGE & UPLOADS

```sql
CREATE TABLE file_uploads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id),
  uploaded_by UUID REFERENCES auth.users(id),
  bucket_name TEXT NOT NULL, -- clients, staff, services, documents
  file_path TEXT NOT NULL,
  file_name TEXT NOT NULL,
  file_size INTEGER,
  file_type TEXT,
  related_to_type TEXT, -- client, service, staff, appointment
  related_to_id UUID,
  is_public BOOLEAN DEFAULT false,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT now(),
  INDEX (organization_id, created_at DESC)
);
```

### 10. AUDITORIA & LOGS

```sql
CREATE TABLE audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id),
  user_id UUID REFERENCES auth.users(id),
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL, -- client, appointment, service, staff, settings
  entity_id UUID,
  old_values JSONB,
  new_values JSONB,
  ip_address TEXT,
  user_agent TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  INDEX (organization_id, created_at DESC),
  INDEX (user_id),
  INDEX (action)
);

-- Login Audit
CREATE TABLE login_audit (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id),
  organization_id UUID,
  email TEXT,
  ip_address TEXT,
  user_agent TEXT,
  status TEXT, -- success, failed, 2fa
  reason TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  INDEX (user_id, created_at DESC),
  INDEX (created_at DESC)
);
```

---

## 🔐 ROW LEVEL SECURITY (RLS) POLICIES

```sql
-- Enable RLS on all tables
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE organization_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE services ENABLE ROW LEVEL SECURITY;
ALTER TABLE staff_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
-- ... etc for all tables

-- Profiles: Users can see their own profile
CREATE POLICY "Users can view own profile" 
  ON profiles FOR SELECT 
  USING (auth.uid() = id);

CREATE POLICY "Users can update own profile"
  ON profiles FOR UPDATE
  USING (auth.uid() = id);

-- Organizations: Users can access their organizations
CREATE POLICY "Users can view their organizations"
  ON organizations FOR SELECT
  USING (
    id IN (
      SELECT organization_id FROM organization_users 
      WHERE user_id = auth.uid() AND is_active = true
    )
    OR owner_id = auth.uid()
  );

CREATE POLICY "Owners can update their organization"
  ON organizations FOR UPDATE
  USING (owner_id = auth.uid());

-- Clients: Users can only see clients in their organization
CREATE POLICY "Users can view organization clients"
  ON clients FOR SELECT
  USING (
    organization_id IN (
      SELECT organization_id FROM organization_users 
      WHERE user_id = auth.uid() AND is_active = true
    )
  );

CREATE POLICY "Users can insert clients in their organization"
  ON clients FOR INSERT
  WITH CHECK (
    organization_id IN (
      SELECT organization_id FROM organization_users 
      WHERE user_id = auth.uid() AND is_active = true
    )
  );

-- Similar policies for UPDATE/DELETE based on role permissions

-- Appointments: Prevent double booking
CREATE POLICY "No overlapping appointments"
  ON appointments FOR INSERT
  WITH CHECK (
    NOT EXISTS (
      SELECT 1 FROM appointments a
      WHERE a.staff_id = appointments.staff_id
      AND a.status != 'cancelled'
      AND a.organization_id = appointments.organization_id
      AND (
        (a.start_time, a.end_time) OVERLAPS 
        (appointments.start_time, appointments.end_time)
      )
    )
  );

-- Add similar policies for all tables based on organization_id
```

---

## ⚙️ FUNÇÕES SUPABASE (PL/pgSQL)

### 1. Create Organization

```sql
CREATE OR REPLACE FUNCTION create_organization(
  p_name TEXT,
  p_slug TEXT,
  p_business_type TEXT,
  p_email TEXT,
  p_phone TEXT
)
RETURNS JSON AS $$
DECLARE
  v_org_id UUID;
  v_user_id UUID;
BEGIN
  v_user_id := auth.uid();
  
  INSERT INTO organizations (name, slug, business_type, email, phone, owner_id)
  VALUES (p_name, p_slug, p_business_type, p_email, p_phone, v_user_id)
  RETURNING id INTO v_org_id;
  
  -- Add user as owner
  INSERT INTO organization_users (organization_id, user_id, role)
  VALUES (v_org_id, v_user_id, 'owner');
  
  RETURN json_build_object(
    'id', v_org_id,
    'name', p_name,
    'slug', p_slug
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
```

### 2. Handle Appointment Confirmation

```sql
CREATE OR REPLACE FUNCTION confirm_appointment(
  p_appointment_id UUID
)
RETURNS VOID AS $$
BEGIN
  UPDATE appointments
  SET status = 'confirmed', updated_at = now()
  WHERE id = p_appointment_id;
  
  -- Create notification
  INSERT INTO notifications (
    organization_id, recipient_phone, type, title, message,
    channel, status, scheduled_for
  )
  SELECT 
    a.organization_id,
    c.phone,
    'appointment_confirmed',
    'Agendamento Confirmado',
    'Seu agendamento foi confirmado em ' || TO_CHAR(a.start_time, 'DD/MM/YYYY HH:MM'),
    'whatsapp',
    'pending',
    now()
  FROM appointments a
  JOIN clients c ON a.client_id = c.id
  WHERE a.id = p_appointment_id;
  
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
```

### 3. Process Appointment Completion

```sql
CREATE OR REPLACE FUNCTION complete_appointment(
  p_appointment_id UUID,
  p_payment_method TEXT DEFAULT 'cash',
  p_amount DECIMAL DEFAULT NULL
)
RETURNS JSON AS $$
DECLARE
  v_price DECIMAL;
  v_org_id UUID;
BEGIN
  -- Get appointment and service data
  SELECT a.organization_id, s.price INTO v_org_id, v_price
  FROM appointments a
  JOIN services s ON a.service_id = s.id
  WHERE a.id = p_appointment_id;
  
  -- Mark as completed
  UPDATE appointments
  SET status = 'completed', updated_at = now()
  WHERE id = p_appointment_id;
  
  -- Record transaction
  INSERT INTO transactions (
    organization_id, appointment_id, type, amount, method, status
  )
  VALUES (v_org_id, p_appointment_id, 'income', COALESCE(p_amount, v_price), p_payment_method, 'completed');
  
  -- Update client stats
  UPDATE clients
  SET 
    total_spent = total_spent + COALESCE(p_amount, v_price),
    total_visits = total_visits + 1,
    last_visit_at = now()
  WHERE id = (SELECT client_id FROM appointments WHERE id = p_appointment_id);
  
  RETURN json_build_object('status', 'completed', 'amount', COALESCE(p_amount, v_price));
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
```

### 4. Calculate Financial Metrics

```sql
CREATE OR REPLACE FUNCTION calculate_monthly_metrics(p_org_id UUID, p_month DATE)
RETURNS VOID AS $$
DECLARE
  v_revenue DECIMAL := 0;
  v_expenses DECIMAL := 0;
  v_appointments INT := 0;
  v_unique_clients INT := 0;
BEGIN
  -- Calculate revenue
  SELECT COALESCE(SUM(amount), 0) INTO v_revenue
  FROM transactions
  WHERE organization_id = p_org_id
  AND type = 'income'
  AND DATE_TRUNC('month', created_at) = DATE_TRUNC('month', p_month);
  
  -- Calculate appointments
  SELECT COUNT(*) INTO v_appointments
  FROM appointments
  WHERE organization_id = p_org_id
  AND DATE_TRUNC('month', start_time) = DATE_TRUNC('month', p_month)
  AND status = 'completed';
  
  -- Calculate unique clients
  SELECT COUNT(DISTINCT client_id) INTO v_unique_clients
  FROM appointments
  WHERE organization_id = p_org_id
  AND DATE_TRUNC('month', start_time) = DATE_TRUNC('month', p_month);
  
  -- Upsert summary
  INSERT INTO financial_summary (
    organization_id, month, revenue, expenses, profit, total_appointments, unique_clients
  )
  VALUES (p_org_id, DATE_TRUNC('month', p_month)::DATE, v_revenue, v_expenses, v_revenue - v_expenses, v_appointments, v_unique_clients)
  ON CONFLICT (organization_id, month) DO UPDATE SET
    revenue = v_revenue,
    expenses = v_expenses,
    profit = v_revenue - v_expenses,
    total_appointments = v_appointments,
    unique_clients = v_unique_clients,
    updated_at = now();
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
```

### 5. Generate Daily Reminders

```sql
CREATE OR REPLACE FUNCTION generate_daily_reminders()
RETURNS TABLE(notification_count INT) AS $$
DECLARE
  v_count INT := 0;
BEGIN
  -- Find appointments scheduled for tomorrow that don't have reminders sent
  INSERT INTO notifications (
    organization_id, recipient_phone, type, title, message,
    channel, status, scheduled_for, metadata
  )
  SELECT 
    a.organization_id,
    c.phone,
    'appointment_reminder',
    'Lembrete de Agendamento',
    'Você tem um agendamento amanhã com ' || s.name || ' às ' || TO_CHAR(a.start_time, 'HH:MM'),
    'whatsapp',
    'pending',
    now() + INTERVAL '24 hours',
    json_build_object('appointment_id', a.id, 'client_name', c.name)
  FROM appointments a
  JOIN clients c ON a.client_id = c.id
  JOIN services s ON a.service_id = s.id
  WHERE DATE(a.start_time) = CURRENT_DATE + INTERVAL '1 day'
  AND a.status IN ('scheduled', 'confirmed')
  AND a.reminder_sent = false;
  
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN QUERY SELECT v_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
```

