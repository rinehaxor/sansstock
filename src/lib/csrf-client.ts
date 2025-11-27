/**
 * Client-side CSRF token utilities
 * Helper functions untuk mendapatkan dan menggunakan CSRF token di frontend
 */

const CSRF_STORAGE_KEY = 'sansstocks.csrfToken';
const CSRF_HEADER_NAME = 'X-CSRF-Token';

/**
 * Get CSRF token from localStorage or fetch from API
 */
export async function getCsrfToken(forceRefresh = false): Promise<string> {
   // Try to get from localStorage first (if not forcing refresh)
   if (!forceRefresh) {
      try {
         const storedToken = localStorage.getItem(CSRF_STORAGE_KEY);
         if (storedToken) {
            return storedToken;
         }
      } catch {
         // Ignore storage errors (e.g., private mode)
      }
   }

   // Fetch from API
   try {
      const response = await fetch('/api/auth/csrf-token', {
         method: 'GET',
         credentials: 'include',
      });

      if (response.ok) {
         const data = await response.json();
         const token = data.csrfToken || '';
         
         // Store in localStorage for future use
         if (token) {
            try {
               localStorage.setItem(CSRF_STORAGE_KEY, token);
            } catch {
               // Ignore storage errors
            }
         }
         
         return token;
      }
   } catch (error) {
      console.warn('Failed to fetch CSRF token:', error);
   }

   return '';
}

/**
 * Fetch with automatic CSRF token attachment
 * Automatically adds CSRF token to POST/PUT/DELETE/PATCH requests
 */
export async function fetchWithCsrf(
   url: string,
   options: RequestInit = {}
): Promise<Response> {
   const method = (options.method || 'GET').toUpperCase();
   const needsCsrf = ['POST', 'PUT', 'DELETE', 'PATCH'].includes(method);

   // Prepare headers
   const headers = new Headers(options.headers);

   // Add CSRF token if needed
   if (needsCsrf) {
      const token = await getCsrfToken();
      if (token) {
         headers.set(CSRF_HEADER_NAME, token);
      }
   }

   // Ensure credentials are included
   const finalOptions: RequestInit = {
      ...options,
      headers,
      credentials: options.credentials || 'include',
   };

   // Perform request
   let response = await fetch(url, finalOptions);

   // If 403 and CSRF error, try refreshing token and retry once
   if (response.status === 403 && needsCsrf) {
      try {
         const errorData = await response.clone().json().catch(() => null);
         if (errorData?.error && typeof errorData.error === 'string' && 
             errorData.error.toLowerCase().includes('csrf')) {
            // Refresh token and retry
            const newToken = await getCsrfToken(true);
            if (newToken) {
               headers.set(CSRF_HEADER_NAME, newToken);
               response = await fetch(url, { ...finalOptions, headers });
            }
         }
      } catch (error) {
         console.warn('Failed to handle CSRF retry:', error);
      }
   }

   return response;
}


