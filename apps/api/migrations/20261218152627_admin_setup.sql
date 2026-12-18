-- First-admin setup mark (/setup). One row at most (id is always 1): once written, POST /setup answers
-- 410 SETUP_CLOSED for good, even if admin_users is emptied later. No FK to admin_users on purpose: nothing
-- that happens to the admin reopens setup. Reopening is an operator decision: delete this row by hand.
-- It also keeps who completed setup, from where and when (the API has no audit table yet).

CREATE TABLE admin_setup (
  id             smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  admin_user_id  uuid NOT NULL,
  admin_email    text NOT NULL,
  ip             text,
  -- 'env' (SETUP_TOKEN) or 'generated' (printed once in the API log); never the token itself.
  token_source   text NOT NULL CHECK (token_source IN ('env', 'generated')),
  completed_at   timestamptz NOT NULL DEFAULT now()
);
