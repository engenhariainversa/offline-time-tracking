// API contract shared by the API, the admin panel and the mobile app, written in zod.
// The API validates request bodies with these schemas; clients validate every response with the same ones.
// Change the API here first: every consumer then fails to typecheck until it is updated.
// Compiled to CommonJS in dist/ so NestJS (CJS), Next.js and Metro all consume plain JS.
import { z } from 'zod';

// ── Errors ──────────────────────────────────────────────────────────────────

/** Body of every non-2xx response: `code` is stable (clients branch on it), `error` is human-readable. */
export const errorBody = z.object({ code: z.string(), error: z.string() });
export type ErrorBody = z.infer<typeof errorBody>;

/** Stable error codes the API can return. */
export const ERROR_CODES = {
  BAD_REQUEST: 'BAD_REQUEST',
  INVALID_CREDENTIALS: 'INVALID_CREDENTIALS',
  UNAUTHORIZED: 'UNAUTHORIZED',
  DEVICE_REVOKED: 'DEVICE_REVOKED',
  NOT_FOUND: 'NOT_FOUND',
  /** POST /setup: the first-admin token does not match (401). */
  SETUP_TOKEN_INVALID: 'SETUP_TOKEN_INVALID',
  /** POST /setup: the email is not in STAFF_BOOTSTRAP_EMAILS (403). */
  SETUP_EMAIL_NOT_ALLOWED: 'SETUP_EMAIL_NOT_ALLOWED',
  /** POST /setup: an admin already exists; setup is closed for good, even with the right token (410). */
  SETUP_CLOSED: 'SETUP_CLOSED',
  /** The password is too short, too long or too common (400). */
  WEAK_PASSWORD: 'WEAK_PASSWORD',
  /** Too many attempts; try again later (429). */
  RATE_LIMITED: 'RATE_LIMITED',
  INTERNAL: 'INTERNAL',
} as const;

// ── Entities ────────────────────────────────────────────────────────────────

const id = z.string().uuid();
const isoDate = z.string().datetime({ offset: true });

export const company = z.object({ id, name: z.string(), document: z.string().nullable() });
export type Company = z.infer<typeof company>;

export const admin = z.object({ id, name: z.string(), email: z.string().email(), companyId: id });
export type Admin = z.infer<typeof admin>;

export const supportPoint = z.object({
  id,
  companyId: id,
  name: z.string(),
  address: z.string().nullable(),
  active: z.boolean(),
  employeeCount: z.number().int().nonnegative(),
});
export type SupportPoint = z.infer<typeof supportPoint>;

export const employee = z.object({
  id,
  supportPointId: id,
  name: z.string(),
  /** Company-issued registration number shown on the badge. */
  registration: z.string(),
  role: z.string().nullable(),
  active: z.boolean(),
});
export type Employee = z.infer<typeof employee>;

export const device = z.object({
  id,
  name: z.string(),
  supportPointId: id,
  assignedAt: isoDate,
  lastSeenAt: isoDate.nullable(),
});
export type Device = z.infer<typeof device>;

// ── Admin auth ──────────────────────────────────────────────────────────────

/** POST /auth/login */
export const loginBody = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1),
});
export type LoginBody = z.infer<typeof loginBody>;

export const loginResponse = z.object({
  accessToken: z.string(),
  /** Seconds until the access token expires. */
  expiresIn: z.number().int().positive(),
  admin,
});
export type LoginResponse = z.infer<typeof loginResponse>;

/** GET /auth/me */
export const meResponse = z.object({ admin, company });
export type MeResponse = z.infer<typeof meResponse>;

// ── First admin (/setup) ────────────────────────────────────────────────────

/** Minimum admin password length (deploy-kit: 12, common passwords refused by the API). */
export const ADMIN_PASSWORD_MIN_LENGTH = 12;
/** bcrypt ignores everything after 72 bytes, so longer passwords are refused instead of silently cut. */
export const ADMIN_PASSWORD_MAX_BYTES = 72;

/** UTF-8 length without TextEncoder/Buffer (the contract compiles with the plain es2022 lib). */
export function utf8Length(value: string): number {
  let bytes = 0;
  for (const ch of value) {
    const cp = ch.codePointAt(0)!;
    bytes += cp < 0x80 ? 1 : cp < 0x800 ? 2 : cp < 0x10000 ? 3 : 4;
  }
  return bytes;
}

export const adminPassword = z
  .string()
  .min(ADMIN_PASSWORD_MIN_LENGTH, `Use at least ${ADMIN_PASSWORD_MIN_LENGTH} characters.`)
  .refine((p) => utf8Length(p) <= ADMIN_PASSWORD_MAX_BYTES, {
    message: `Use at most ${ADMIN_PASSWORD_MAX_BYTES} bytes.`,
  });

/**
 * GET /setup/status (public, no-store). `required` is true only while no admin exists and setup was never
 * completed. `needsCompany` tells the form whether it must ask for the company name (no company yet).
 */
export const setupStatusResponse = z.object({ required: z.boolean(), needsCompany: z.boolean() });
export type SetupStatusResponse = z.infer<typeof setupStatusResponse>;

/**
 * POST /setup (public, protected by the single-use SETUP_TOKEN): creates the first admin and closes setup.
 * `companyName` is required only when no company exists yet; otherwise the admin joins the existing one.
 */
export const setupBody = z.object({
  token: z.string().min(1).max(256),
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().toLowerCase().max(254).email(),
  password: adminPassword,
  companyName: z.string().trim().min(1).max(120).optional(),
});
export type SetupBody = z.infer<typeof setupBody>;

export const setupResponse = z.object({ email: z.string().email() });
export type SetupResponse = z.infer<typeof setupResponse>;

// ── Company data (admin token) ──────────────────────────────────────────────

/** GET /company */
export const companyResponse = company;

/** GET /support-points */
export const supportPointListResponse = z.object({ supportPoints: z.array(supportPoint) });
export type SupportPointListResponse = z.infer<typeof supportPointListResponse>;

/** GET /employees?supportPointId=<uuid> (the filter is optional) */
export const employeeListQuery = z.object({ supportPointId: id.optional() });
export type EmployeeListQuery = z.infer<typeof employeeListQuery>;
export const employeeListResponse = z.object({ employees: z.array(employee) });
export type EmployeeListResponse = z.infer<typeof employeeListResponse>;

// ── Devices ─────────────────────────────────────────────────────────────────

/**
 * POST /devices (admin token): assigns a phone to a support point.
 * Send `deviceId` when the phone was assigned before (reassignment keeps the same device row and
 * invalidates its previous token); omit it on first setup and the API creates the device.
 */
export const assignDeviceBody = z.object({
  deviceId: id.optional(),
  name: z.string().trim().min(1).max(100),
  supportPointId: id,
});
export type AssignDeviceBody = z.infer<typeof assignDeviceBody>;

export const assignDeviceResponse = z.object({
  device,
  supportPoint,
  /** Long-lived token the phone uses for device endpoints; it stops working when the device is reassigned. */
  deviceToken: z.string(),
});
export type AssignDeviceResponse = z.infer<typeof assignDeviceResponse>;

/** GET /devices (admin token): devices currently assigned in the admin's company. */
export const deviceListResponse = z.object({ devices: z.array(device) });
export type DeviceListResponse = z.infer<typeof deviceListResponse>;

/** GET /device/employees (device token): the employees of the device's support point. */
export const deviceEmployeesResponse = z.object({
  supportPoint,
  employees: z.array(employee),
  /** Server time of the snapshot, so the phone can show when the list was last refreshed. */
  generatedAt: isoDate,
});
export type DeviceEmployeesResponse = z.infer<typeof deviceEmployeesResponse>;

// ── Health ──────────────────────────────────────────────────────────────────

/** GET /health */
export const healthResponse = z.object({ status: z.literal('ok'), version: z.string() });
export type HealthResponse = z.infer<typeof healthResponse>;
