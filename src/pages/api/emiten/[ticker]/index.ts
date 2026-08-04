// API: DELETE /api/emiten/[id]
// Hapus emiten dari database berdasarkan ID
// Note: param name adalah "ticker" karena shared route, tapi value yang dikirim dari admin adalah ID numerik
export const prerender = false;

import type { APIRoute } from 'astro';
import sql from '../../../../lib/db';
import { validateAndRefreshSession } from '../../../../lib/auth-session';

export const DELETE: APIRoute = async ({ params, cookies, redirect }) => {
   const sessionResult = await validateAndRefreshSession({ cookies, redirect } as any);
   if (!sessionResult.isValid) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
   }

   const rawId = params.ticker;
   if (!rawId || isNaN(Number(rawId))) {
      return new Response(JSON.stringify({ error: 'ID tidak valid' }), { status: 400 });
   }

   const id = Number(rawId);

   try {
      const result = await sql`
         DELETE FROM emiten WHERE id = ${id} RETURNING id, ticker
      `;

      if (result.length === 0) {
         return new Response(JSON.stringify({ error: 'Emiten tidak ditemukan' }), { status: 404 });
      }

      return new Response(JSON.stringify({ success: true, deleted: result[0] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
   } catch (err: any) {
      console.error('[delete emiten]', err);
      return new Response(JSON.stringify({ error: err.message || 'Database error' }), { status: 500 });
   }
};
