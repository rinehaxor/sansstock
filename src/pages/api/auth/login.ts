export const prerender = false;

import type { APIRoute } from 'astro';
import sql from '../../../lib/db';
import { verifyPassword } from '../../../lib/password';
import { createSession } from '../../../lib/session';
import { loginRateLimit } from '../../../lib/ratelimit';
import { csrfProtection } from '../../../lib/csrf';

export const POST: APIRoute = async (context) => {
   // Security: Rate limiting to prevent brute force attacks
   const rateLimitResponse = loginRateLimit(context);
   if (rateLimitResponse) {
      console.warn(`[SECURITY] Rate limit exceeded for IP: ${context.clientAddress}`);
      return rateLimitResponse;
   }

   // Security: CSRF protection
   const csrfError = csrfProtection(context);
   if (csrfError) {
      console.warn(`[SECURITY] CSRF validation failed for IP: ${context.clientAddress}`);
      return csrfError;
   }

   try {
      const body = await context.request.json();
      const { email, password } = body;

      // Validate input
      if (!email || !password) {
         return new Response(JSON.stringify({ error: 'Email and password are required' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
         });
      }

      // Get user from database
      const users = await sql`
      SELECT id, email, password_hash, name, role, is_active
      FROM users
      WHERE email = ${email.toLowerCase().trim()}
    `;

      const user = users[0];

      // Check if user exists and is active
      if (!user || !user.is_active) {
         return new Response(JSON.stringify({ error: 'Invalid email or password' }), {
            status: 401,
            headers: { 'Content-Type': 'application/json' },
         });
      }

      // Verify password
      const validPassword = await verifyPassword(password, user.password_hash);
      if (!validPassword) {
         console.warn(`[SECURITY] Failed login attempt for email: ${email} from IP: ${context.clientAddress}`);
         return new Response(JSON.stringify({ error: 'Invalid email or password' }), {
            status: 401,
            headers: { 'Content-Type': 'application/json' },
         });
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

      return new Response(
         JSON.stringify({
            success: true,
            user: {
               id: parseInt(user.id),
               email: user.email,
               name: user.name,
               role: user.role,
            },
         }),
         {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
         },
      );
   } catch (error) {
      console.error('[LOGIN] Error:', error);
      return new Response(JSON.stringify({ error: 'Internal server error' }), {
         status: 500,
         headers: { 'Content-Type': 'application/json' },
      });
   }
};
