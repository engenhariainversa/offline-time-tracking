import { clearSession } from '@/lib/session';

/** GET /logout clears the session cookie (also where expired sessions are sent). */
export async function GET() {
  await clearSession();
  // Relative Location: behind the proxy, request.url may carry the container's internal host.
  return new Response(null, { status: 303, headers: { Location: '/login' } });
}
