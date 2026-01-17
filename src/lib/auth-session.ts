import type { APIContext } from 'astro';
import { getSession } from './session';
import sql from './db';

export interface SessionResult {
   isValid: boolean;
   email?: string;
   userId?: string;
   error?: string;
}

/**
 * Validate PostgreSQL session
 * This checks if the user has a valid session_id cookie and the session exists in the database
 */
export async function validateAndRefreshSession(context: APIContext): Promise<SessionResult> {
   const sessionId = context.cookies.get('session_id');

   // No session cookie = not authenticated
   if (!sessionId) {
      return { isValid: false, error: 'No session found' };
   }

   try {
      // Get session from database (auto-validates expiry)
      const session = await getSession(sessionId.value);

      if (!session) {
         // Session expired or invalid, clear cookie
         context.cookies.delete('session_id', { path: '/' });
         return { isValid: false, error: 'Session expired or invalid' };
      }

      // Get user data from database
      const users = await sql`
         SELECT id, email, name, role, is_active
         FROM users
         WHERE id = ${session.user_id} AND is_active = true
      `;

      const user = users[0];

      if (!user) {
         // User not found or inactive, clear session
         context.cookies.delete('session_id', { path: '/' });
         return { isValid: false, error: 'User not found or inactive' };
      }

      return {
         isValid: true,
         email: user.email,
         userId: user.id.toString(),
      };
   } catch (error) {
      // Clear cookie on any error
      context.cookies.delete('session_id', { path: '/' });
      return {
         isValid: false,
         error: error instanceof Error ? error.message : 'Unknown error',
      };
   }
}

/**
 * Clear all authentication cookies
 */
export function clearAuthCookies(context: APIContext): void {
   context.cookies.delete('session_id', { path: '/' });
   // Also clear old Supabase cookies if they exist
   context.cookies.delete('sb-access-token', { path: '/' });
   context.cookies.delete('sb-refresh-token', { path: '/' });
}
