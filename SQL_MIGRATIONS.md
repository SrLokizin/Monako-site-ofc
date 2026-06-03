# MIGRATIONS SQL - MONAKO DATABASE

## Migration 1: Initial Schema

```sql
-- ============================================
-- 001_initial_schema.sql
-- ============================================

-- Enable extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================
-- AUTH & ORGANIZATIONS
-- ============================================

CREATE TABLE profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT UNIQUE NOT NULL,
  full_name TEXT,
  avatar_url TEXT,
  phone TEXT,
  role TEXT DEFAULT 'user',
  organization_id UUID,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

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
  business_type TEXT NOT NULL,
  owner_id UUID NOT NULL REFERENCES auth.users(id),
  subscription_status TEXT DEFAULT 'trial',
  subscription_plan TEXT DEFAULT 'free',
  subscription_id TEXT,
  asaas_customer_id TEXT,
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

CREATE TABLE organization_users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL,
  can_manage_team BOOLEAN DEFAULT false,
  can_manage_billing BOOLEAN DEFAULT false,
  can_manage_schedule BOOLEAN DEFAULT false,
  can_manage_clients BOOLEAN DEFAULT false,
  can_view_reports BOOLEAN DEFAULT false,
  is_active BOOLEAN DEFAULT true,
  joined_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(organization_id, user_id)
);

-- ============================================
-- CLIENTES
-- ============================================

CREATE TABLE clients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  phone TEXT,
  email TEXT,
  birth_date DATE,
  gender TEXT,
  notes TEXT,
  tags JSONB DEFAULT '[]',
  photo_url TEXT,
  status TEXT DEFAULT 'active',
  total_spent DECIMAL(10, 2) DEFAULT 0,
  total_visits INTEGER DEFAULT 0,
  last_visit_at TIMESTAMPTZ,
  lifetime_value DECIMAL(10, 2) DEFAULT 0,
  is_vip BOOLEAN DEFAULT false,
  is_recurring BOOLEAN DEFAULT false,
  preferences JSONB DEFAULT '{}',
  medical_info JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX idx_clients_org ON clients(organization_id, status);
CREATE INDEX idx_clients_name ON clients(organization_id, name);

CREATE TABLE client_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES organizations(id),
  action TEXT NOT NULL,
  description TEXT,
  data JSONB DEFAULT '{}',
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX idx_client_history ON client_history(client_id, created_at DESC);

-- ============================================
-- SERVIÇOS
-- ============================================

CREATE TABLE services (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  category TEXT,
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
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX idx_services_org ON services(organization_id, is_active);

-- ============================================
-- EQUIPE
-- ============================================

CREATE TABLE staff_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id),
  name TEXT NOT NULL,
  email TEXT,
  phone TEXT,
  specialty TEXT,
  photo_url TEXT,
  hire_date DATE,
  status TEXT DEFAULT 'active',
  role TEXT DEFAULT 'professional',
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
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX idx_staff_org ON staff_members(organization_id, status);

CREATE TABLE staff_working_hours (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id UUID NOT NULL REFERENCES staff_members(id) ON DELETE CASCADE,
  day_of_week INTEGER NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  is_working BOOLEAN DEFAULT true,
  UNIQUE(staff_id, day_of_week)
);

CREATE TABLE staff_services (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id UUID NOT NULL REFERENCES staff_members(id) ON DELETE CASCADE,
  service_id UUID NOT NULL REFERENCES services(id) ON DELETE CASCADE,
  duration_minutes INTEGER,
  price DECIMAL(10, 2),
  UNIQUE(staff_id, service_id)
);

CREATE TABLE staff_availability (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id UUID NOT NULL REFERENCES staff_members(id) ON DELETE CASCADE,
  date_from DATE NOT NULL,
  date_to DATE NOT NULL,
  time_from TIME,
  time_to TIME,
  type TEXT NOT NULL,
  reason TEXT,
  is_recurring BOOLEAN DEFAULT false,
  recurrence_pattern TEXT,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX idx_staff_availability ON staff_availability(staff_id, date_from, date_to);

-- ============================================
-- AGENDAMENTOS
-- ============================================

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
  status TEXT DEFAULT 'scheduled',
  payment_status TEXT DEFAULT 'pending',
  payment_method TEXT,
  payment_id TEXT,
  notes TEXT,
  client_notes TEXT,
  staff_notes TEXT,
  reminder_sent BOOLEAN DEFAULT false,
  reminder_sent_at TIMESTAMPTZ,
  is_recurring BOOLEAN DEFAULT false,
  recurrence_pattern TEXT,
  recurrence_parent_id UUID,
  color_tag TEXT DEFAULT '#FF6D29',
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX idx_appointments_org ON appointments(organization_id, start_time DESC);
CREATE INDEX idx_appointments_client ON appointments(client_id, start_time DESC);
CREATE INDEX idx_appointments_staff ON appointments(staff_id, start_time DESC);
CREATE INDEX idx_appointments_status ON appointments(status);

CREATE TABLE appointment_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_id UUID NOT NULL REFERENCES appointments(id) ON DELETE CASCADE,
  action TEXT NOT NULL,
  old_data JSONB,
  new_data JSONB,
  changed_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX idx_appointment_history ON appointment_history(appointment_id, created_at DESC);

-- ============================================
-- PAGAMENTOS
-- ============================================

CREATE TABLE transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  appointment_id UUID REFERENCES appointments(id),
  type TEXT NOT NULL,
  amount DECIMAL(10, 2) NOT NULL,
  method TEXT NOT NULL,
  status TEXT DEFAULT 'completed',
  external_id TEXT,
  description TEXT,
  notes TEXT,
  metadata JSONB DEFAULT '{}',
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX idx_transactions_org ON transactions(organization_id, created_at DESC);
CREATE INDEX idx_transactions_status ON transactions(status);

CREATE TABLE financial_summary (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id),
  month DATE NOT NULL,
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

-- ============================================
-- ASSINATURA
-- ============================================

CREATE TABLE subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id),
  plan_id TEXT NOT NULL,
  asaas_subscription_id TEXT UNIQUE,
  status TEXT DEFAULT 'active',
  current_period_start DATE,
  current_period_end DATE,
  price DECIMAL(10, 2),
  currency TEXT DEFAULT 'BRL',
  billing_cycle TEXT DEFAULT 'monthly',
  auto_renew BOOLEAN DEFAULT true,
  next_billing_date DATE,
  cancelled_at TIMESTAMPTZ,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE subscription_plans (
  id TEXT PRIMARY KEY,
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

CREATE TABLE invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id),
  subscription_id UUID REFERENCES subscriptions(id),
  asaas_invoice_id TEXT UNIQUE,
  status TEXT DEFAULT 'pending',
  amount DECIMAL(10, 2) NOT NULL,
  due_date DATE,
  paid_at TIMESTAMPTZ,
  pdf_url TEXT,
  invoice_number TEXT UNIQUE,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX idx_invoices_org ON invoices(organization_id, created_at DESC);

-- ============================================
-- NOTIFICAÇÕES
-- ============================================

CREATE TABLE notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id),
  recipient_id UUID REFERENCES auth.users(id),
  recipient_phone TEXT,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  status TEXT DEFAULT 'pending',
  channel TEXT NOT NULL,
  external_id TEXT,
  metadata JSONB DEFAULT '{}',
  scheduled_for TIMESTAMPTZ,
  sent_at TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ,
  read_at TIMESTAMPTZ,
  retry_count INTEGER DEFAULT 0,
  max_retries INTEGER DEFAULT 3,
  error_message TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX idx_notifications_org ON notifications(organization_id, created_at DESC);
CREATE INDEX idx_notifications_status ON notifications(status);
CREATE INDEX idx_notifications_channel ON notifications(channel);

CREATE TABLE whatsapp_integrations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id),
  business_account_id TEXT NOT NULL,
  phone_number TEXT NOT NULL,
  access_token TEXT NOT NULL,
  status TEXT DEFAULT 'active',
  last_checked_at TIMESTAMPTZ,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(organization_id)
);

-- ============================================
-- STORAGE
-- ============================================

CREATE TABLE file_uploads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id),
  uploaded_by UUID REFERENCES auth.users(id),
  bucket_name TEXT NOT NULL,
  file_path TEXT NOT NULL,
  file_name TEXT NOT NULL,
  file_size INTEGER,
  file_type TEXT,
  related_to_type TEXT,
  related_to_id UUID,
  is_public BOOLEAN DEFAULT false,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX idx_file_uploads_org ON file_uploads(organization_id, created_at DESC);

-- ============================================
-- AUDITORIA
-- ============================================

CREATE TABLE audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id),
  user_id UUID REFERENCES auth.users(id),
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id UUID,
  old_values JSONB,
  new_values JSONB,
  ip_address TEXT,
  user_agent TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX idx_audit_logs_org ON audit_logs(organization_id, created_at DESC);
CREATE INDEX idx_audit_logs_user ON audit_logs(user_id);
CREATE INDEX idx_audit_logs_action ON audit_logs(action);

CREATE TABLE login_audit (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id),
  organization_id UUID,
  email TEXT,
  ip_address TEXT,
  user_agent TEXT,
  status TEXT,
  reason TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX idx_login_audit_user ON login_audit(user_id, created_at DESC);
CREATE INDEX idx_login_audit_created ON login_audit(created_at DESC);

-- ============================================
-- INSERT DEFAULT SUBSCRIPTION PLANS
-- ============================================

INSERT INTO subscription_plans (id, name, description, monthly_price, annual_price, max_users, max_clients, max_staff, storage_gb, features) VALUES
('free', 'Plano Gratuito', 'Perfeito para começar', 0, 0, 1, 100, 1, 1, '{"appointments": true, "clients": true, "basic_reports": true}'),
('starter', 'Starter', 'Para pequenos salões', 99, 990, 3, 500, 5, 5, '{"appointments": true, "clients": true, "staff": true, "whatsapp": false, "reports": true}'),
('pro', 'Pro', 'Para profissionais', 299, 2990, 10, 2000, 20, 25, '{"appointments": true, "clients": true, "staff": true, "whatsapp": true, "reports": true, "advanced_analytics": true}'),
('business', 'Business', 'Enterprise', 799, 7990, 50, 10000, 100, 100, '{"all": true}')
ON CONFLICT DO NOTHING;
```

## Migration 2: Row Level Security

```sql
-- ============================================
-- 002_rls_policies.sql
-- ============================================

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
ALTER TABLE file_uploads ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

-- ============================================
-- PROFILES POLICIES
-- ============================================

CREATE POLICY "Users can view own profile"
  ON profiles FOR SELECT
  USING (auth.uid() = id);

CREATE POLICY "Users can update own profile"
  ON profiles FOR UPDATE
  USING (auth.uid() = id);

CREATE POLICY "Anyone can insert own profile"
  ON profiles FOR INSERT
  WITH CHECK (auth.uid() = id);

-- ============================================
-- ORGANIZATIONS POLICIES
-- ============================================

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

CREATE POLICY "Owners can delete their organization"
  ON organizations FOR DELETE
  USING (owner_id = auth.uid());

-- ============================================
-- ORGANIZATION_USERS POLICIES
-- ============================================

CREATE POLICY "Users can view org users in their organization"
  ON organization_users FOR SELECT
  USING (
    organization_id IN (
      SELECT organization_id FROM organization_users
      WHERE user_id = auth.uid() AND is_active = true
    )
  );

CREATE POLICY "Org admins can manage users"
  ON organization_users FOR ALL
  USING (
    organization_id IN (
      SELECT organization_id FROM organization_users
      WHERE user_id = auth.uid()
      AND role IN ('owner', 'admin')
      AND is_active = true
    )
  );

-- ============================================
-- CLIENTS POLICIES
-- ============================================

CREATE POLICY "Users can view clients in their organization"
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

CREATE POLICY "Users can update clients in their organization"
  ON clients FOR UPDATE
  USING (
    organization_id IN (
      SELECT organization_id FROM organization_users
      WHERE user_id = auth.uid() AND is_active = true
    )
  );

CREATE POLICY "Users can delete clients in their organization"
  ON clients FOR DELETE
  USING (
    organization_id IN (
      SELECT organization_id FROM organization_users
      WHERE user_id = auth.uid()
      AND role IN ('owner', 'admin', 'manager')
      AND is_active = true
    )
  );

-- ============================================
-- SERVICES POLICIES
-- ============================================

CREATE POLICY "Users can view services in their organization"
  ON services FOR SELECT
  USING (
    organization_id IN (
      SELECT organization_id FROM organization_users
      WHERE user_id = auth.uid() AND is_active = true
    )
  );

CREATE POLICY "Managers can manage services"
  ON services FOR ALL
  USING (
    organization_id IN (
      SELECT organization_id FROM organization_users
      WHERE user_id = auth.uid()
      AND role IN ('owner', 'admin', 'manager')
      AND is_active = true
    )
  );

-- ============================================
-- STAFF_MEMBERS POLICIES
-- ============================================

CREATE POLICY "Users can view staff in their organization"
  ON staff_members FOR SELECT
  USING (
    organization_id IN (
      SELECT organization_id FROM organization_users
      WHERE user_id = auth.uid() AND is_active = true
    )
  );

CREATE POLICY "Managers can manage staff"
  ON staff_members FOR ALL
  USING (
    organization_id IN (
      SELECT organization_id FROM organization_users
      WHERE user_id = auth.uid()
      AND role IN ('owner', 'admin', 'manager')
      AND is_active = true
    )
  );

-- ============================================
-- APPOINTMENTS POLICIES
-- ============================================

CREATE POLICY "Users can view appointments in their organization"
  ON appointments FOR SELECT
  USING (
    organization_id IN (
      SELECT organization_id FROM organization_users
      WHERE user_id = auth.uid() AND is_active = true
    )
  );

CREATE POLICY "Users can create appointments"
  ON appointments FOR INSERT
  WITH CHECK (
    organization_id IN (
      SELECT organization_id FROM organization_users
      WHERE user_id = auth.uid() AND is_active = true
    )
  );

CREATE POLICY "Users can update appointments"
  ON appointments FOR UPDATE
  USING (
    organization_id IN (
      SELECT organization_id FROM organization_users
      WHERE user_id = auth.uid() AND is_active = true
    )
  );

-- Prevent double booking
CREATE POLICY "No overlapping appointments for staff"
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

-- ============================================
-- TRANSACTIONS POLICIES
-- ============================================

CREATE POLICY "Users can view transactions in their organization"
  ON transactions FOR SELECT
  USING (
    organization_id IN (
      SELECT organization_id FROM organization_users
      WHERE user_id = auth.uid() AND is_active = true
    )
  );

CREATE POLICY "Only staff can create transactions"
  ON transactions FOR INSERT
  WITH CHECK (
    organization_id IN (
      SELECT organization_id FROM organization_users
      WHERE user_id = auth.uid()
      AND role IN ('owner', 'admin', 'manager')
      AND is_active = true
    )
  );

-- ============================================
-- NOTIFICATIONS POLICIES
-- ============================================

CREATE POLICY "Users can view their notifications"
  ON notifications FOR SELECT
  USING (
    recipient_id = auth.uid()
    OR organization_id IN (
      SELECT organization_id FROM organization_users
      WHERE user_id = auth.uid() AND is_active = true
    )
  );

-- ============================================
-- FILE_UPLOADS POLICIES
-- ============================================

CREATE POLICY "Users can view files in their organization"
  ON file_uploads FOR SELECT
  USING (
    organization_id IN (
      SELECT organization_id FROM organization_users
      WHERE user_id = auth.uid() AND is_active = true
    )
  );

CREATE POLICY "Users can upload files to their organization"
  ON file_uploads FOR INSERT
  WITH CHECK (
    organization_id IN (
      SELECT organization_id FROM organization_users
      WHERE user_id = auth.uid() AND is_active = true
    )
    AND uploaded_by = auth.uid()
  );
```

