-- Migration: Create submissions, admin_users, and submission_rate_limits tables with RLS
-- Project: Lennon Briggs (@lennonhauls)

-- 1. Approved administrators table (managed only via SQL / service_role)
CREATE TABLE IF NOT EXISTS public.admin_users (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL UNIQUE,
  role text NOT NULL DEFAULT 'admin' CHECK (role IN ('admin', 'super_admin')),
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL
);

ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Approved admins can read own admin record"
  ON public.admin_users
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

-- 2. Submissions table (all website forms, applications, and program inquiries)
CREATE TABLE IF NOT EXISTS public.submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_token uuid NOT NULL UNIQUE,
  submission_type text NOT NULL CHECK (
    submission_type IN ('quick-contact', 'start-company', 'dispatch', 'lease-on', 'contact')
  ),
  source_page text NOT NULL CHECK (char_length(source_page) BETWEEN 1 AND 64),
  program_id text CHECK (
    program_id IS NULL OR program_id IN ('playbook', 'strategyCall', 'authorityLaunch', 'mentorship', 'community')
  ),
  full_name text NOT NULL CHECK (char_length(full_name) BETWEEN 1 AND 160),
  email text NOT NULL CHECK (char_length(email) BETWEEN 3 AND 254),
  phone text NOT NULL CHECK (char_length(phone) BETWEEN 7 AND 40),
  company_name text CHECK (company_name IS NULL OR char_length(company_name) <= 160),
  answers jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(answers) = 'object'),
  consent_given boolean NOT NULL CHECK (consent_given = true),
  consent_text text NOT NULL CHECK (char_length(consent_text) BETWEEN 10 AND 1000),
  consent_version text NOT NULL CHECK (char_length(consent_version) BETWEEN 1 AND 40),
  status text NOT NULL DEFAULT 'New' CHECK (
    status IN ('New', 'Contacted', 'In Progress', 'Closed', 'Spam')
  ),
  internal_notes text NOT NULL DEFAULT '' CHECK (char_length(internal_notes) <= 10000),
  submitted_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_submissions_submitted_at_desc
  ON public.submissions (submitted_at DESC);

CREATE INDEX IF NOT EXISTS idx_submissions_status
  ON public.submissions (status);

CREATE INDEX IF NOT EXISTS idx_submissions_type
  ON public.submissions (submission_type);

CREATE INDEX IF NOT EXISTS idx_submissions_program_id
  ON public.submissions (program_id)
  WHERE program_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_submissions_email_lower
  ON public.submissions (lower(email));

CREATE OR REPLACE FUNCTION public.set_submissions_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_submissions_updated_at ON public.submissions;
CREATE TRIGGER trg_submissions_updated_at
  BEFORE UPDATE ON public.submissions
  FOR EACH ROW
  EXECUTE FUNCTION public.set_submissions_updated_at();

ALTER TABLE public.submissions ENABLE ROW LEVEL SECURITY;

-- Only approved admins may read or update submissions.
-- Public visitors (anon) have zero direct access; submissions enter via Edge Function.
CREATE POLICY "Approved admins can read submissions"
  ON public.submissions
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.admin_users au
      WHERE au.user_id = (SELECT auth.uid())
    )
  );

CREATE POLICY "Approved admins can update submissions"
  ON public.submissions
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.admin_users au
      WHERE au.user_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.admin_users au
      WHERE au.user_id = (SELECT auth.uid())
    )
  );

-- 3. Server-side rate limiting table (Edge Function service_role only)
CREATE TABLE IF NOT EXISTS public.submission_rate_limits (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  ip_hash text NOT NULL CHECK (char_length(ip_hash) = 64),
  submission_type text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_rate_limits_ip_created
  ON public.submission_rate_limits (ip_hash, created_at DESC);

ALTER TABLE public.submission_rate_limits ENABLE ROW LEVEL SECURITY;
