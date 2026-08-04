// API: PATCH /api/emiten/[ticker]/toggle
// Toggle status aktif/nonaktif emiten berdasarkan ID
export const prerender = false;

import type { APIRoute } from 'astro';
import sql from '../../../../lib/db';
import { validateAndRefreshSession } from '../../../../lib/auth-session';

export const PATCH: APIRoute = async ({ request, params, cookies, redirect }) => {
   const sessionResult = await validateAndRefreshSession({ cookies, redirect } as any);
   if (!sessionResult.isValid) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
   }

   const id = params.ticker; // reused as id in this route
   if (!id || isNaN(Number(id))) {
      return new Response(JSON.stringify({ error: 'ID tidak valid' }), { status: 400 });
   }

   let body: { isActive?: boolean } = {};
   try {
      body = await request.json();
   } catch {}

   const isActive = typeof body.isActive === 'boolean' ? body.isActive : true;

   try {
      const result = await sql`
         UPDATE emiten
         SET is_active = ${isActive}, updated_at = NOW()
         WHERE id = ${Number(id)}
         RETURNING id, ticker, is_active
      `;

      if (result.length === 0) {
         return new Response(JSON.stringify({ error: 'Emiten tidak ditemukan' }), { status: 404 });
      }

      return new Response(JSON.stringify({ success: true, emiten: result[0] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
   } catch (err: any) {
      console.error('[toggle emiten]', err);
      return new Response(JSON.stringify({ error: err.message || 'Database error' }), { status: 500 });
   }
};
