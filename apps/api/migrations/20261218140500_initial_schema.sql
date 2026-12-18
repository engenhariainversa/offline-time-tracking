-- Initial schema: companies, support points, employees, admin users and devices.
-- Plain SQL, applied in order by src/db/migrate.ts inside a transaction. Never edit a migration
-- that is already on main: add a new one instead (pnpm --filter api db:migrate:new --name <name>).

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE companies (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name        text NOT NULL,
  document    text UNIQUE,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE support_points (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id  uuid NOT NULL REFERENCES companies (id) ON DELETE RESTRICT,
  name        text NOT NULL,
  address     text,
  active      boolean NOT NULL DEFAULT true,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, name)
);
CREATE INDEX support_points_company_id_idx ON support_points (company_id);

CREATE TABLE employees (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id        uuid NOT NULL REFERENCES companies (id) ON DELETE RESTRICT,
  support_point_id  uuid NOT NULL REFERENCES support_points (id) ON DELETE RESTRICT,
  name              text NOT NULL,
  registration      text NOT NULL,
  role              text,
  active            boolean NOT NULL DEFAULT true,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, registration)
);
CREATE INDEX employees_support_point_id_idx ON employees (support_point_id);

CREATE TABLE admin_users (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id     uuid NOT NULL REFERENCES companies (id) ON DELETE RESTRICT,
  name           text NOT NULL,
  email          text NOT NULL,
  password_hash  text NOT NULL,
  active         boolean NOT NULL DEFAULT true,
  last_login_at  timestamptz,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);
-- Emails are stored lowercased by the API; the index enforces uniqueness regardless of case.
CREATE UNIQUE INDEX admin_users_email_key ON admin_users (lower(email));

-- A phone kept at a support point. token_version is embedded in the device JWT: bumping it
-- (reassignment, revocation) invalidates every token issued before.
CREATE TABLE devices (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id        uuid NOT NULL REFERENCES companies (id) ON DELETE RESTRICT,
  support_point_id  uuid NOT NULL REFERENCES support_points (id) ON DELETE RESTRICT,
  name              text NOT NULL,
  token_version     integer NOT NULL DEFAULT 1,
  assigned_by       uuid REFERENCES admin_users (id) ON DELETE SET NULL,
  assigned_at       timestamptz NOT NULL DEFAULT now(),
  last_seen_at      timestamptz,
  revoked_at        timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX devices_support_point_id_idx ON devices (support_point_id);
