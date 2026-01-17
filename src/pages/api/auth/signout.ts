export const prerender = false;

import type { APIRoute } from 'astro';
import { deleteSession } from '../../../lib/session';
import { csrfProtection, clearCsrfToken } from '../../../lib/csrf';
import { createSuccessResponse, createErrorResponse } from '../../../lib/error-handler';
import { apiRateLimit } from '../../../lib/ratelimit';

async function clearSessionCookies(context: Parameters<APIRoute>[0]) {
   // Get session ID from cookie
   const sessionId = context.cookies.get('session_id')?.value;

   // Delete session from database if it exists
   if (sessionId) {
      try {
         await deleteSession(sessionId);
      } catch (error) {
         console.error('[SIGNOUT] Error deleting session:', error);
      }
   }

   // Clear cookies
   context.cookies.delete('session_id', { path: '/' });
   // Also clear old Supabase cookies if they exist
   context.cookies.delete('sb-access-token', { path: '/' });
   context.cookies.delete('sb-refresh-token', { path: '/' });
   clearCsrfToken(context);
}

export const POST: APIRoute = async (context) => {
   const rateLimitError = apiRateLimit(context);
   if (rateLimitError) {
      return rateLimitError;
   }

   const csrfError = csrfProtection(context);
   if (csrfError) {
      return csrfError;
   }

   try {
      await clearSessionCookies(context);
      return createSuccessResponse({ redirect: '/portal/access' });
   } catch (error) {
      return createErrorResponse(error, 500, 'POST /api/auth/signout');
   }
};

export const GET: APIRoute = async () => {
   return createErrorResponse('INVALID_OPERATION', 405, 'GET /api/auth/signout');
};
