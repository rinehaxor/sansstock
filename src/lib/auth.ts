import type { APIContext } from 'astro';
import sql from '../lib/db';
import { getSession } from './session';

export interface User {
   id: number;
   email: string;
   name: string | null;
   role: string;
   is_active: boolean;
}

/**
 * Get authenticated user from session cookie
 * Returns user object if session is valid, null otherwise
 */
export async function getAuthenticatedUser(context: APIContext): Promise<User | null> {
   const sessionId = context.cookies.get('session_id')?.value;
   if (!sessionId) {
      return null;
   }

   try {
      // Get session (auto-updates last_accessed_at)
      const session = await getSession(sessionId);
      if (!session) {
         return null;
      }

      // Get user from database
      const users = await sql`
      SELECT id, email, name, role, is_active
      FROM users
      WHERE id = ${session.user_id} AND is_active = true
    `;

      if (!users[0]) {
         return null;
      }

      return {
         id: parseInt(users[0].id),
         email: users[0].email,
         name: users[0].name,
         role: users[0].role,
         is_active: users[0].is_active,
      };
   } catch (error) {
      console.error('[AUTH] Error getting authenticated user:', error);
      return null;
   }
}

/**
 * Check if user is admin
 * Returns true if user is authenticated and has admin role
 */
export async function isAdmin(context: APIContext): Promise<boolean> {
   const user = await getAuthenticatedUser(context);
   if (!user) {
      return false;
   }

   // Check if user has valid email (basic validation)
   if (!user.email || !user.email.includes('@')) {
      return false;
   }

   // Check if user has admin role
   return user.role === 'admin';
}

/**
 * Legacy function for backward compatibility
 * Returns null (no longer supported with PostgreSQL)
 * @deprecated Use getAuthenticatedUser instead
 */
export async function getAuthenticatedSupabase(context: APIContext) {
   // This function is no longer supported with PostgreSQL migration
   // Keeping it for backward compatibility during migration
   // All code should use getAuthenticatedUser() instead
   console.warn('[AUTH] getAuthenticatedSupabase() is deprecated. Use getAuthenticatedUser() instead.');
   return null;
}
