-- Migration: Digital Guides, Orders, Customer Access, and Storage Buckets
-- Preserves existing public.submissions, public.admin_users, and public.submission_rate_limits

-- Shared updated_at trigger helper (reuse existing or create)
CREATE OR REPLACE FUNCTION public.set_row_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- 1. Digital Guides / Products
CREATE TABLE IF NOT EXISTS public.guides (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE CHECK (char_length(slug) BETWEEN 2 AND 120),
  title text NOT NULL CHECK (char_length(title) BETWEEN 2 AND 160),
  short_description text NOT NULL CHECK (char_length(short_description) BETWEEN 1 AND 320),
  detailed_description text NOT NULL DEFAULT '',
  category text NOT NULL DEFAULT 'Startup & Compliance',
  contents jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(contents) = 'array'),
  original_price_cents integer NOT NULL DEFAULT 0 CHECK (original_price_cents >= 0),
  discounted_price_cents integer CHECK (discounted_price_cents IS NULL OR discounted_price_cents >= 0),
  is_free boolean NOT NULL DEFAULT false,
  cover_image_path text NOT NULL DEFAULT '',
  cover_image_url text NOT NULL DEFAULT '',
  preview_pdf_path text NOT NULL DEFAULT '',
  preview_pdf_url text NOT NULL DEFAULT '',
  full_pdf_path text NOT NULL DEFAULT '',
  is_featured boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_guides_status_featured
  ON public.guides (status, is_featured DESC, created_at DESC);

DROP TRIGGER IF EXISTS trg_guides_updated_at ON public.guides;
CREATE TRIGGER trg_guides_updated_at
  BEFORE UPDATE ON public.guides
  FOR EACH ROW
  EXECUTE FUNCTION public.set_row_updated_at();

ALTER TABLE public.guides ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public can read published guides"
  ON public.guides
  FOR SELECT
  TO anon, authenticated
  USING (status = 'published');

CREATE POLICY "Approved admins can manage all guides"
  ON public.guides
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.admin_users au
      WHERE au.user_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.admin_users au
      WHERE au.user_id = (SELECT auth.uid())
    )
  );

-- 2. Purchase Orders (Instagram DM / manual verification + free guide claims)
CREATE TABLE IF NOT EXISTS public.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_code text NOT NULL UNIQUE CHECK (char_length(order_code) BETWEEN 4 AND 32),
  guide_id uuid NOT NULL REFERENCES public.guides(id) ON DELETE RESTRICT,
  customer_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  customer_name text NOT NULL CHECK (char_length(customer_name) BETWEEN 2 AND 160),
  customer_email text NOT NULL CHECK (char_length(customer_email) BETWEEN 3 AND 254),
  customer_phone text NOT NULL DEFAULT '',
  instagram_handle text NOT NULL DEFAULT '',
  amount_cents integer NOT NULL DEFAULT 0 CHECK (amount_cents >= 0),
  payment_method text NOT NULL DEFAULT 'instagram_dm' CHECK (payment_method IN ('instagram_dm', 'free_claim', 'stripe', 'other')),
  payment_status text NOT NULL DEFAULT 'pending_verification' CHECK (payment_status IN ('pending_verification', 'approved', 'rejected')),
  purchase_message text NOT NULL DEFAULT '',
  admin_notes text NOT NULL DEFAULT '',
  verified_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_orders_created_at_desc
  ON public.orders (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_orders_status
  ON public.orders (payment_status);

CREATE INDEX IF NOT EXISTS idx_orders_customer_email_lower
  ON public.orders (lower(customer_email));

CREATE INDEX IF NOT EXISTS idx_orders_guide_id
  ON public.orders (guide_id);

DROP TRIGGER IF EXISTS trg_orders_updated_at ON public.orders;
CREATE TRIGGER trg_orders_updated_at
  BEFORE UPDATE ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.set_row_updated_at();

ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Customers can read own orders"
  ON public.orders
  FOR SELECT
  TO authenticated
  USING (
    (SELECT auth.uid()) = customer_user_id
    OR lower(customer_email) = lower(coalesce((SELECT auth.jwt() ->> 'email'), ''))
  );

CREATE POLICY "Approved admins can manage all orders"
  ON public.orders
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.admin_users au
      WHERE au.user_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.admin_users au
      WHERE au.user_id = (SELECT auth.uid())
    )
  );

-- 3. Customer Guide Access (granted upon admin order approval or free claim)
CREATE TABLE IF NOT EXISTS public.customer_guide_access (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  customer_email text NOT NULL CHECK (char_length(customer_email) BETWEEN 3 AND 254),
  guide_id uuid NOT NULL REFERENCES public.guides(id) ON DELETE CASCADE,
  order_id uuid REFERENCES public.orders(id) ON DELETE SET NULL,
  granted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  granted_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_customer_guide_access_unique_active
  ON public.customer_guide_access (lower(customer_email), guide_id)
  WHERE revoked_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_customer_guide_access_user
  ON public.customer_guide_access (user_id)
  WHERE user_id IS NOT NULL;

ALTER TABLE public.customer_guide_access ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Customers can read own guide access"
  ON public.customer_guide_access
  FOR SELECT
  TO authenticated
  USING (
    revoked_at IS NULL
    AND (
      (SELECT auth.uid()) = user_id
      OR lower(customer_email) = lower(coalesce((SELECT auth.jwt() ->> 'email'), ''))
    )
  );

CREATE POLICY "Approved admins can manage customer guide access"
  ON public.customer_guide_access
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.admin_users au
      WHERE au.user_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.admin_users au
      WHERE au.user_id = (SELECT auth.uid())
    )
  );

-- 4. Storage Buckets (public covers/previews, private full PDFs)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('guide-covers', 'guide-covers', true, 10485760, ARRAY['image/jpeg', 'image/png', 'image/webp']),
  ('guide-previews', 'guide-previews', true, 26214400, ARRAY['application/pdf']),
  ('guide-files', 'guide-files', false, 104857600, ARRAY['application/pdf'])
ON CONFLICT (id) DO NOTHING;

-- Storage RLS policies
CREATE POLICY "Public can view guide covers and previews"
  ON storage.objects
  FOR SELECT
  TO anon, authenticated
  USING (bucket_id IN ('guide-covers', 'guide-previews'));

CREATE POLICY "Approved admins can manage guide storage objects"
  ON storage.objects
  FOR ALL
  TO authenticated
  USING (
    bucket_id IN ('guide-covers', 'guide-previews', 'guide-files')
    AND EXISTS (
      SELECT 1 FROM public.admin_users au
      WHERE au.user_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    bucket_id IN ('guide-covers', 'guide-previews', 'guide-files')
    AND EXISTS (
      SELECT 1 FROM public.admin_users au
      WHERE au.user_id = (SELECT auth.uid())
    )
  );
