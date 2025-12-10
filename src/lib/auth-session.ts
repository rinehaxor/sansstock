import type { APIContext } from 'astro';
import { supabase } from '../db/supabase';
import { setSecureCookie } from './cookies';

export interface SessionResult {
   isValid: boolean;
   email?: string;
   userId?: string;
   error?: string;
}

/**
 * Validate and refresh session if needed
 * This handles automatic token refresh when access token is expired
 */
export async function validateAndRefreshSession(context: APIContext): Promise<SessionResult> {
   const accessToken = context.cookies.get('sb-access-token');
   const refreshToken = context.cookies.get('sb-refresh-token');

   // No tokens = not authenticated
   if (!accessToken || !refreshToken) {
      return { isValid: false, error: 'No authentication tokens found' };
   }

   try {
      // Try to set session with existing tokens
      const { data, error } = await supabase.auth.setSession({
         access_token: accessToken.value,
         refresh_token: refreshToken.value,
      });

      if (error) {
         // Session invalid, clear cookies
         context.cookies.delete('sb-access-token', { path: '/' });
         context.cookies.delete('sb-refresh-token', { path: '/' });
         return { isValid: false, error: error.message };
      }

      // Check if we got a new session (token was refreshed)
      if (data.session) {
         const newAccessToken = data.session.access_token;
         const newRefreshToken = data.session.refresh_token;

         // Update cookies with new tokens if they changed
         if (newAccessToken !== accessToken.value) {
            setSecureCookie(context, 'sb-access-token', newAccessToken, {
               maxAge: 60 * 60 * 24 * 7, // 7 days
            });
         }

         if (newRefreshToken !== refreshToken.value) {
            setSecureCookie(context, 'sb-refresh-token', newRefreshToken, {
               maxAge: 60 * 60 * 24 * 30, // 30 days
            });
         }

         return {
            isValid: true,
            email: data.user?.email,
            userId: data.user?.id,
         };
      }

      return { isValid: false, error: 'No session data returned' };
   } catch (error) {
      // Clear cookies on any error
      context.cookies.delete('sb-access-token', { path: '/' });
      context.cookies.delete('sb-refresh-token', { path: '/' });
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
   context.cookies.delete('sb-access-token', { path: '/' });
   context.cookies.delete('sb-refresh-token', { path: '/' });
}
