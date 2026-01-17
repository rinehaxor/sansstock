export const prerender = false;

import type { APIRoute } from 'astro';
import sql from '../../lib/db';

export const GET: APIRoute = async () => {
   const rows = await sql`select now() as now, current_database() as db`;
   return new Response(JSON.stringify(rows[0]), {
      headers: { 'content-type': 'application/json' },
   });
};
