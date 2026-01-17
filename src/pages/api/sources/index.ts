export const prerender = false;

import type { APIRoute } from 'astro';
import sql from '../../../lib/db';
import { isAdmin, getAuthenticatedUser } from '../../../lib/auth';
import { csrfProtection } from '../../../lib/csrf';
import { apiRateLimit } from '../../../lib/ratelimit';
import { createErrorResponse, createSuccessResponse, ErrorMessages } from '../../../lib/error-handler';
import { sanitizeString } from '../../../lib/validation';

// GET /api/sources - Public (untuk dropdown)
export const GET: APIRoute = async () => {
   try {
      const data = await sql`
         SELECT id, name, slug
         FROM sources
         WHERE is_active = true
         ORDER BY name ASC
      `;

      return createSuccessResponse(data || []);
   } catch (error) {
      return createErrorResponse(error, 500, 'GET /api/sources');
   }
};

// POST /api/sources - Admin only (untuk membuat source baru)
export const POST: APIRoute = async (context) => {
   // Rate limiting
   const rateLimitError = apiRateLimit(context);
   if (rateLimitError) {
      return rateLimitError;
   }

   // CSRF Protection
   const csrfError = csrfProtection(context);
   if (csrfError) {
      return csrfError;
   }

   // Check if user is admin
   const admin = await isAdmin(context);
   if (!admin) {
      return createErrorResponse(ErrorMessages.FORBIDDEN, 403, 'POST /api/sources');
   }

   try {
      let body;
      try {
         body = await context.request.json();
      } catch (parseError) {
         console.error('Error parsing request body:', parseError);
         return createErrorResponse('Invalid JSON in request body', 400, 'POST /api/sources');
      }

      if (!body || typeof body !== 'object') {
         return createErrorResponse('Request body must be an object', 400, 'POST /api/sources');
      }

      const { name } = body;

      if (!name || typeof name !== 'string' || name.trim().length === 0) {
         return createErrorResponse('Source name is required', 400, 'POST /api/sources');
      }

      const sanitizedName = sanitizeString(name.trim());

      if (sanitizedName.length < 2) {
         return createErrorResponse('Source name must be at least 2 characters', 400, 'POST /api/sources');
      }

      // Generate slug from name
      let slug = sanitizedName
         .toLowerCase()
         .replace(/[^a-z0-9]+/g, '-')
         .replace(/(^-|-$)/g, '');

      // Ensure slug is not empty
      if (!slug || slug.length === 0) {
         slug = sanitizedName.toLowerCase().replace(/[^a-z0-9]/g, '');
         if (!slug || slug.length === 0) {
            return createErrorResponse('Cannot generate valid slug from source name', 400, 'POST /api/sources');
         }
      }

      // Check if source with same slug already exists using PostgreSQL
      const sourcesBySlug = await sql`
         SELECT id, name, slug FROM sources WHERE slug = ${slug} LIMIT 1
      `;

      let existingSource = sourcesBySlug[0] || null;

      // If not found by slug, check by name (case-insensitive)
      if (!existingSource) {
         const sourcesByName = await sql`
            SELECT id, name, slug FROM sources WHERE LOWER(name) = LOWER(${sanitizedName}) LIMIT 1
         `;
         existingSource = sourcesByName[0] || null;
      }

      if (existingSource) {
         // Return existing source
         return createSuccessResponse({ id: existingSource.id, name: existingSource.name, slug: existingSource.slug }, 200);
      }

      // Create new source using PostgreSQL
      const newSources = await sql`
         INSERT INTO sources (name, slug, is_active)
         VALUES (${sanitizedName}, ${slug}, true)
         RETURNING id, name, slug
      `;

      if (!newSources || newSources.length === 0) {
         return createErrorResponse(new Error('Failed to create source: no data returned'), 500, 'POST /api/sources - insert');
      }

      const newSource = newSources[0];

      return createSuccessResponse(newSource, 201);
   } catch (error) {
      // Log detailed error information
      console.error('Unexpected error in POST /api/sources:', error);
      if (error instanceof Error) {
         console.error('Error message:', error.message);
         console.error('Error stack:', error.stack);
      } else {
         console.error('Error object:', JSON.stringify(error, null, 2));
      }
      return createErrorResponse(error, 500, 'POST /api/sources');
   }
};
