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
  /** POST /support-points, PATCH: another point of the company has this name (409). */
  SUPPORT_POINT_NAME_TAKEN: 'SUPPORT_POINT_NAME_TAKEN',
  /** POST/PATCH /employees: another active employee of the company has this code (409). */
  EMPLOYEE_CODE_TAKEN: 'EMPLOYEE_CODE_TAKEN',
  /** POST/PATCH /employees: another employee of the company has this registration (409). */
  EMPLOYEE_REGISTRATION_TAKEN: 'EMPLOYEE_REGISTRATION_TAKEN',
  /** POST /device/sync-batches: the batch id belongs to another company (409). */
  BATCH_ID_CONFLICT: 'BATCH_ID_CONFLICT',
  INTERNAL: 'INTERNAL',
} as const;

// ── Entities ────────────────────────────────────────────────────────────────

const id = z.string().uuid();
const isoDate = z.string().datetime({ offset: true });

export const company = z.object({ id, name: z.string(), document: z.string().nullable() });
export type Company = z.infer<typeof company>;

export const admin = z.object({ id, name: z.string(), email: z.string().email(), companyId: id });
export type Admin = z.infer<typeof admin>;

export const TIME_ZONE_DEFAULT = 'America/Sao_Paulo';
/** IANA time zone name, checked against the runtime's Intl database. */
export const timeZone = z
  .string()
  .min(1)
  .max(64)
  .refine(
    (tz) => {
      try {
        new Intl.DateTimeFormat('en-US', { timeZone: tz });
        return true;
      } catch {
        return false;
      }
    },
    { message: 'Unknown time zone.' },
  );

export const supportPoint = z.object({
  id,
  companyId: id,
  name: z.string(),
  address: z.string().nullable(),
  /** Zone the admin uses to show this point's entries (responses are not re-validated against Intl). */
  timeZone: z.string(),
  active: z.boolean(),
  employeeCount: z.number().int().nonnegative(),
});
export type SupportPoint = z.infer<typeof supportPoint>;

export const EMPLOYEE_CODE_MAX = 9999;
/** The number an employee types on the phone. Integer: 0042 and 42 are the same code. */
export const employeeCode = z.number().int().min(0).max(EMPLOYEE_CODE_MAX);

export const employee = z.object({
  id,
  /** Home support point (D3: the employee can punch at any point of the company). */
  supportPointId: id,
  name: z.string(),
  code: employeeCode,
  /** Company-issued registration number shown on the badge. */
  registration: z.string(),
  role: z.string().nullable(),
  active: z.boolean(),
});
export type Employee = z.infer<typeof employee>;

export const deviceStatus = z.enum(['pending', 'active', 'revoked']);
export type DeviceStatus = z.infer<typeof deviceStatus>;

export const device = z.object({
  id,
  name: z.string(),
  supportPointId: id,
  status: deviceStatus,
  assignedAt: isoDate,
  pairedAt: isoDate.nullable(),
  lastSeenAt: isoDate.nullable(),
  lastSyncAt: isoDate.nullable(),
  revokedAt: isoDate.nullable(),
  appVersion: z.string().nullable(),
  /** queue_size of the device's last batch (entries waiting on the phone); null before the first sync. */
  lastQueueSize: z.number().int().nonnegative().nullable(),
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

/** POST /support-points */
export const createSupportPointBody = z.object({
  name: z.string().trim().min(1).max(120),
  address: z.string().trim().max(300).nullable().optional(),
  timeZone: timeZone.default(TIME_ZONE_DEFAULT),
});
export type CreateSupportPointBody = z.infer<typeof createSupportPointBody>;

/** PATCH /support-points/:id (every field optional) */
export const updateSupportPointBody = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  address: z.string().trim().max(300).nullable().optional(),
  timeZone: timeZone.optional(),
  active: z.boolean().optional(),
});
export type UpdateSupportPointBody = z.infer<typeof updateSupportPointBody>;

/** GET /employees?supportPointId=&active=true|false&q= (all optional) */
export const employeeListQuery = z.object({
  supportPointId: id.optional(),
  active: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  q: z.string().trim().max(100).optional(),
});
export type EmployeeListQuery = z.infer<typeof employeeListQuery>;

export const employeeListResponse = z.object({ employees: z.array(employee) });
export type EmployeeListResponse = z.infer<typeof employeeListResponse>;

/** Response of POST /support-points and PATCH /support-points/:id. */
export const supportPointResponse = z.object({ supportPoint });
export type SupportPointResponse = z.infer<typeof supportPointResponse>;

/** Response of POST /employees and PATCH /employees/:id. */
export const employeeResponse = z.object({ employee });
export type EmployeeResponse = z.infer<typeof employeeResponse>;

/** POST /employees */
export const createEmployeeBody = z.object({
  name: z.string().trim().min(1).max(120),
  code: employeeCode,
  registration: z.string().trim().min(1).max(40),
  role: z.string().trim().max(80).nullable().optional(),
  supportPointId: id,
});
export type CreateEmployeeBody = z.infer<typeof createEmployeeBody>;

/** PATCH /employees/:id */
export const updateEmployeeBody = createEmployeeBody.partial().extend({ active: z.boolean().optional() });
export type UpdateEmployeeBody = z.infer<typeof updateEmployeeBody>;

/** GET /employees/next-code: lowest code free among active employees; null when all are taken. */
export const nextEmployeeCodeResponse = z.object({ code: employeeCode.nullable() });
export type NextEmployeeCodeResponse = z.infer<typeof nextEmployeeCodeResponse>;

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

/** GET /device/employees (device token): every active employee of the company (D3) and the device's current support point. */
export const deviceEmployeesResponse = z.object({
  supportPoint,
  employees: z.array(employee),
  /** Server time of the snapshot, so the phone can show when the list was last refreshed. */
  generatedAt: isoDate,
});
export type DeviceEmployeesResponse = z.infer<typeof deviceEmployeesResponse>;

/** POST /devices/:id/revoke (admin): the device token stops working at once. Returns the updated device. */
export const deviceResponse = z.object({ device });
export type DeviceResponse = z.infer<typeof deviceResponse>;

// ── Sync ────────────────────────────────────────────────────────────────────

export const SYNC_BATCH_MAX_ENTRIES = 200;

/** One entry as the phone uploads it. `id` is made by the phone (UUID v4): the idempotency key. */
export const timeEntryUpload = z.object({
  id,
  employeeId: id,
  employeeCode,
  supportPointId: id,
  /** Device id the phone had when punching; can differ from the uploading device after a re-pairing. */
  recordedDeviceId: id,
  recordedAt: isoDate,
  tzOffsetMinutes: z.number().int().min(-840).max(840),
  /** Local monotonic counter (SQLite AUTOINCREMENT). */
  sequence: z.number().int().nonnegative(),
});
export type TimeEntryUpload = z.infer<typeof timeEntryUpload>;

/** POST /device/sync-batches. Resending the same `id` returns the stored result. */
export const syncBatchBody = z
  .object({
    id,
    sentAt: isoDate,
    queueSize: z.number().int().nonnegative(),
    entries: z.array(timeEntryUpload).min(1).max(SYNC_BATCH_MAX_ENTRIES),
  })
  .refine((b) => new Set(b.entries.map((e) => e.id)).size === b.entries.length, {
    message: 'Entry ids must be unique within a batch.',
    path: ['entries'],
  });
export type SyncBatchBody = z.infer<typeof syncBatchBody>;

export const SYNC_ITEM_REASONS = ['EMPLOYEE_NOT_FOUND', 'SUPPORT_POINT_NOT_FOUND', 'ID_CONFLICT'] as const;
export const syncItemStatus = z.enum(['accepted', 'duplicate', 'rejected']);
export type SyncItemStatus = z.infer<typeof syncItemStatus>;

export const syncEntryResult = z.object({ id, status: syncItemStatus, reason: z.string().nullable() });
export type SyncEntryResult = z.infer<typeof syncEntryResult>;

const syncCounts = z.object({
  accepted: z.number().int().nonnegative(),
  duplicate: z.number().int().nonnegative(),
  rejected: z.number().int().nonnegative(),
});

export const syncBatchResponse = z.object({
  batchId: id,
  /** Server time the batch was first received (also the phone's clock reference). */
  receivedAt: isoDate,
  clockSkewMs: z.number().int(),
  /** True when this id had already been received: nothing new was written. */
  replayed: z.boolean(),
  results: z.array(syncEntryResult),
  counts: syncCounts,
});
export type SyncBatchResponse = z.infer<typeof syncBatchResponse>;

export const TIME_ENTRY_FLAGS = [
  'clock_skew',
  'future',
  'clock_rewind',
  'before_registration',
  'code_changed',
] as const;
export const timeEntryFlag = z.enum(TIME_ENTRY_FLAGS);
export type TimeEntryFlag = z.infer<typeof timeEntryFlag>;

export const syncBatch = z.object({
  id,
  deviceId: id,
  supportPointId: id,
  deviceSentAt: isoDate,
  receivedAt: isoDate,
  clockSkewMs: z.number().int(),
  entryCount: z.number().int().nonnegative(),
  acceptedCount: z.number().int().nonnegative(),
  duplicateCount: z.number().int().nonnegative(),
  rejectedCount: z.number().int().nonnegative(),
  queueSize: z.number().int().nonnegative(),
  appVersion: z.string().nullable(),
});
export type SyncBatch = z.infer<typeof syncBatch>;

/** GET /devices/:id/sync-batches?before=<iso>&limit=<1..100> */
export const syncBatchListQuery = z.object({
  before: isoDate.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
export type SyncBatchListQuery = z.infer<typeof syncBatchListQuery>;
export const syncBatchListResponse = z.object({ batches: z.array(syncBatch), nextBefore: isoDate.nullable() });
export type SyncBatchListResponse = z.infer<typeof syncBatchListResponse>;

export const syncBatchItem = z.object({
  entryId: id,
  position: z.number().int().nonnegative(),
  status: syncItemStatus,
  reason: z.string().nullable(),
  employeeId: id.nullable(),
  employeeCode,
  employeeName: z.string().nullable(),
  supportPointId: id,
  recordedDeviceId: id,
  recordedAt: isoDate,
  tzOffsetMinutes: z.number().int(),
  /** Flags of the stored entry (empty for rejected items). */
  flags: z.array(timeEntryFlag),
});
export type SyncBatchItem = z.infer<typeof syncBatchItem>;

/** GET /sync-batches/:id */
export const syncBatchDetailResponse = z.object({
  batch: syncBatch,
  device,
  supportPoint,
  items: z.array(syncBatchItem),
});
export type SyncBatchDetailResponse = z.infer<typeof syncBatchDetailResponse>;

// ── Health ──────────────────────────────────────────────────────────────────

/** GET /health */
export const healthResponse = z.object({ status: z.literal('ok'), version: z.string() });
export type HealthResponse = z.infer<typeof healthResponse>;
