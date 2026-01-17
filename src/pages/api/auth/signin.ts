// With `output: 'static'` configured:
export const prerender = false;

import type { APIRoute } from 'astro';
import sql from '../../../lib/db';
import { verifyPassword } from '../../../lib/password';
import { createSession } from '../../../lib/session';
import { csrfProtection, rotateCsrfToken } from '../../../lib/csrf';
import { loginRateLimit } from '../../../lib/ratelimit';
import { createErrorResponse, ErrorMessages } from '../../../lib/error-handler';

export const POST: APIRoute = async (context) => {
   // Rate limiting - prevent brute force attacks
   const rateLimitError = loginRateLimit(context);
   if (rateLimitError) {
      return rateLimitError;
   }

   const csrfError = csrfProtection(context);
   if (csrfError) {
      return csrfError;
   }

   // Support both form-data and JSON for backward compatibility
   let email: string | undefined;
   let password: string | undefined;

   const contentType = context.request.headers.get('content-type') || '';

   if (contentType.includes('multipart/form-data') || contentType.includes('application/x-www-form-urlencoded')) {
      const formData = await context.request.formData();
      email = formData.get('email')?.toString();
      password = formData.get('password')?.toString();
   } else {
      try {
         const body = await context.request.json();
         email = body.email;
         password = body.password;
      } catch (error) {
         return createErrorResponse(ErrorMessages.MISSING_REQUIRED_FIELDS, 400, 'POST /api/auth/signin');
      }
   }

   if (!email || !password) {
      return createErrorResponse(ErrorMessages.MISSING_REQUIRED_FIELDS, 400, 'POST /api/auth/signin');
   }

   try {
      // Get user from database
      const users = await sql`
         SELECT id, email, password_hash, name, role, is_active
         FROM users
         WHERE email = ${email.toLowerCase().trim()}
      `;

      const user = users[0];

      // Check if user exists and is active
      if (!user || !user.is_active) {
         return createErrorResponse('Invalid login credentials', 401, 'POST /api/auth/signin');
      }

      // Verify password
      const validPassword = await verifyPassword(password, user.password_hash);
      if (!validPassword) {
         return createErrorResponse('Invalid login credentials', 401, 'POST /api/auth/signin');
      }

      // Create session
      const session = await createSession(parseInt(user.id));

      // Set session cookie
      context.cookies.set('session_id', session.id, {
         httpOnly: true,
         secure: import.meta.env.PROD,
         sameSite: 'lax',
         maxAge: 30 * 24 * 60 * 60, // 30 days
         path: '/',
      });

      // Update last login timestamp
      await sql`
         UPDATE users
         SET last_login_at = NOW()
         WHERE id = ${user.id}
      `;

      // Generate and set CSRF token after successful login
      const csrfToken = rotateCsrfToken(context);

      return new Response(
         JSON.stringify({
            success: true,
            redirect: '/dashboard',
            csrfToken,
            user: {
               id: parseInt(user.id),
               email: user.email,
               name: user.name,
               role: user.role,
            },
         }),
         {
            status: 200,
            headers: {
               'Content-Type': 'application/json',
            },
         }
      );
   } catch (error) {
      console.error('[SIGNIN] Error:', error);
      return createErrorResponse(error, 500, 'POST /api/auth/signin');
   }
};
