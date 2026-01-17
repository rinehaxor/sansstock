export const prerender = false;

import type { APIRoute } from 'astro';
import { deleteSession } from '../../../lib/session';

export const POST: APIRoute = async ({ cookies }) => {
   try {
      const sessionId = cookies.get('session_id')?.value;

      // Delete session from database if it exists
      if (sessionId) {
         await deleteSession(sessionId);
      }

      // Delete session cookie
      cookies.delete('session_id', { path: '/' });

      return new Response(JSON.stringify({ success: true, message: 'Logged out successfully' }), {
         status: 200,
         headers: { 'Content-Type': 'application/json' },
      });
   } catch (error) {
      console.error('[LOGOUT] Error:', error);
      return new Response(JSON.stringify({ error: 'Internal server error' }), {
         status: 500,
         headers: { 'Content-Type': 'application/json' },
      });
   }
};
