import type { APIRoute } from 'astro';
import { isAdmin } from '../../../lib/auth';
import { csrfProtection } from '../../../lib/csrf';
import { apiRateLimit } from '../../../lib/ratelimit';
import { isAutomationKeyTableMissing, revokeAutomationKey, rotateAutomationKey } from '../../../lib/automation-key';

export const prerender = false;

function json(body: object, status = 200) {
   return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

const manageKey: APIRoute = async (context) => {
   if (import.meta.env.PROD && context.url.protocol !== 'https:') return json({ error: 'Gunakan HTTPS untuk mengelola API key.' }, 403);
   const rateLimit = apiRateLimit(context);
   if (rateLimit) return rateLimit;
   if (!(await isAdmin(context))) return json({ error: 'Akses admin diperlukan.' }, 403);

   const csrfError = csrfProtection(context);
   if (csrfError) {
      csrfError.headers.set('Cache-Control', 'no-store');
      return csrfError;
   }

   try {
      if (context.request.method === 'DELETE') return json({ updatedAt: await revokeAutomationKey() });
      return json(await rotateAutomationKey(), 201);
   } catch (error) {
      if (isAutomationKeyTableMissing(error)) return json({ error: 'Terapkan migrasi API key CMS untuk mengaktifkan pengelolaan.' }, 503);
      console.error('[automation] API key management failed');
      return json({ error: 'Gagal memperbarui API key integrasi.' }, 500);
   }
};

export const POST = manageKey;
export const DELETE = manageKey;
