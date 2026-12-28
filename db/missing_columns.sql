-- Adds the columns/tables the backend code uses but db/init.sql was missing.
-- Safe to run more than once.

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Used by routes/requests.js and routes/adminRequests.js
ALTER TABLE public.admin_asset_requests
    ADD COLUMN IF NOT EXISTS source_request_id uuid,
    ADD COLUMN IF NOT EXISTS target_employee_id uuid;

-- 2. Used by routes/fines.js
CREATE TABLE IF NOT EXISTS public.fines (
    fine_id     uuid DEFAULT public.uuid_generate_v4() PRIMARY KEY,
    employee_id uuid,
    issued_by   uuid,
    amount      numeric(12,2) NOT NULL DEFAULT 0,
    reason      text,
    is_read     boolean DEFAULT false,
    created_at  timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);
