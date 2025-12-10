/**
 * Client-side session management
 * Automatically refreshes auth tokens before they expire
 */

const SESSION_CHECK_INTERVAL = 5 * 60 * 1000; // Check every 5 minutes
const TOKEN_REFRESH_THRESHOLD = 10 * 60 * 1000; // Refresh if token expires in 10 minutes

interface TokenPayload {
   exp: number; // Expiration timestamp in seconds
   iat: number; // Issued at timestamp in seconds
}

/**
 * Decode JWT token to get expiration time
 */
function decodeJWT(token: string): TokenPayload | null {
   try {
      const base64Url = token.split('.')[1];
      const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
      const jsonPayload = decodeURIComponent(
         atob(base64)
            .split('')
            .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
            .join('')
      );
      return JSON.parse(jsonPayload);
   } catch (error) {
      console.error('Failed to decode JWT:', error);
      return null;
   }
}

/**
 * Get cookie value by name
 */
function getCookie(name: string): string | null {
   const value = `; ${document.cookie}`;
   const parts = value.split(`; ${name}=`);
   if (parts.length === 2) {
      return parts.pop()?.split(';').shift() || null;
   }
   return null;
}

/**
 * Check if access token needs refresh
 */
function shouldRefreshToken(): boolean {
   const accessToken = getCookie('sb-access-token');
   if (!accessToken) {
      return false;
   }

   const payload = decodeJWT(accessToken);
   if (!payload || !payload.exp) {
      return false;
   }

   const expiresAt = payload.exp * 1000; // Convert to milliseconds
   const now = Date.now();
   const timeUntilExpiry = expiresAt - now;

   // Refresh if token expires in less than 10 minutes
   return timeUntilExpiry < TOKEN_REFRESH_THRESHOLD;
}

/**
 * Refresh session by reloading the page
 * The server-side will handle token refresh automatically
 */
async function refreshSession(): Promise<void> {
   try {
      console.log('[Auth] Refreshing session...');

      // Simply reload the page - server-side middleware will refresh tokens
      // This is safer than trying to refresh on client-side
      window.location.reload();
   } catch (error) {
      console.error('[Auth] Failed to refresh session:', error);
      // Redirect to login if refresh fails
      window.location.href = '/portal/access';
   }
}

/**
 * Start session monitoring
 */
function startSessionMonitoring(): void {
   // Check immediately on load
   if (shouldRefreshToken()) {
      refreshSession();
      return;
   }

   // Then check periodically
   setInterval(() => {
      if (shouldRefreshToken()) {
         refreshSession();
      }
   }, SESSION_CHECK_INTERVAL);
}

// Auto-start monitoring when script loads
if (typeof window !== 'undefined') {
   // Wait for page to be fully loaded
   if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', startSessionMonitoring);
   } else {
      startSessionMonitoring();
   }
}

export { startSessionMonitoring, shouldRefreshToken, refreshSession };
