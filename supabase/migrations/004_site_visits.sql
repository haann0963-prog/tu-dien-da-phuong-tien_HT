-- Migration 004: Thống kê tổng lượt truy cập web theo ngày (chỉ Admin được xem)

CREATE TABLE IF NOT EXISTS public.site_visits (
    visit_date DATE PRIMARY KEY,
    visit_count BIGINT NOT NULL DEFAULT 0,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Hàm RPC tăng lượt truy cập cho ngày hiện tại (múi giờ Việt Nam Asia/Ho_Chi_Minh)
CREATE OR REPLACE FUNCTION public.increment_site_visit()
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_today DATE := (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date;
BEGIN
    INSERT INTO public.site_visits (visit_date, visit_count, updated_at)
    VALUES (v_today, 1, now())
    ON CONFLICT (visit_date) DO UPDATE
    SET
        visit_count = public.site_visits.visit_count + 1,
        updated_at = now();
END;
$$;

REVOKE ALL ON FUNCTION public.increment_site_visit() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.increment_site_visit() TO anon, authenticated;

-- Bật RLS và chỉ cho phép tài khoản có role 'admin' trong public.profiles đọc dữ liệu
ALTER TABLE public.site_visits ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admin can view site_visits" ON public.site_visits;
CREATE POLICY "Admin can view site_visits"
    ON public.site_visits
    FOR SELECT
    TO authenticated
    USING (
        EXISTS (
            SELECT 1
            FROM public.profiles p
            WHERE p.id = auth.uid()
              AND p.role = 'admin'
        )
    );
