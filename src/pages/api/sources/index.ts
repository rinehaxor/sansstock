export const prerender = false;

import type { APIRoute } from 'astro';
import { supabase, supabaseAdmin } from '../../../db/supabase';
import { isAdmin, getAuthenticatedUser, getAuthenticatedSupabase } from '../../../lib/auth';
import { csrfProtection } from '../../../lib/csrf';
import { apiRateLimit } from '../../../lib/ratelimit';
import { createErrorResponse, createSuccessResponse, ErrorMessages } from '../../../lib/error-handler';
import { sanitizeString } from '../../../lib/validation';

// GET /api/sources - Public (untuk dropdown)
export const GET: APIRoute = async () => {
   try {
      const { data, error } = await supabase.from('sources').select('id, name, slug').eq('is_active', true).order('name');

      if (error) {
         return createErrorResponse(error, 500, 'GET /api/sources');
      }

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

   // Get authenticated Supabase client
   const authenticatedClient = await getAuthenticatedSupabase(context);
   if (!authenticatedClient) {
      return createErrorResponse(ErrorMessages.UNAUTHORIZED, 401, 'POST /api/sources');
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

      // Check if source with same slug already exists (slug is unique)
      const { data: existingSourcesBySlug, error: errorBySlug } = await authenticatedClient.from('sources').select('id, name, slug').eq('slug', slug).limit(1);

      if (errorBySlug) {
         console.error('Error checking existing source by slug:', errorBySlug);
         return createErrorResponse(errorBySlug, 500, 'POST /api/sources - check existing by slug');
      }

      // Also check by name (case-insensitive) - but only if not found by slug
      let existingSource = existingSourcesBySlug && existingSourcesBySlug.length > 0 ? existingSourcesBySlug[0] : null;

      // If not found by slug, try to find by name using a more specific query
      // Use pattern matching that works better with Supabase
      if (!existingSource) {
         try {
            // Try using text search or get a limited set and filter
            const { data: sourcesByName, error: errorByName } = await authenticatedClient.from('sources').select('id, name, slug').limit(100); // Limit to avoid performance issues

            if (!errorByName && sourcesByName) {
               existingSource = sourcesByName.find((s) => s.name.toLowerCase().trim() === sanitizedName.toLowerCase().trim()) || null;
            } else if (errorByName) {
               console.warn('Warning: Could not check sources by name:', errorByName);
               // Continue anyway, we'll rely on slug uniqueness
            }
         } catch (err) {
            console.warn('Warning: Error checking sources by name:', err);
            // Continue anyway
         }
      }

      if (existingSource) {
         // Return existing source with consistent structure
         return createSuccessResponse({ id: existingSource.id, name: existingSource.name, slug: existingSource.slug }, 200);
      }

      // Create new source
      // Use supabaseAdmin to bypass RLS after admin verification
      // This is safe because we've already verified the user is admin
      // If supabaseAdmin is not available, fallback to authenticatedClient
      // (but this may fail if RLS policy doesn't allow insert)
      const adminClient = supabaseAdmin || authenticatedClient;

      if (!supabaseAdmin) {
         console.warn('SUPABASE_SERVICE_ROLE_KEY not set. Using authenticated client (may fail if RLS policy blocks insert).');
      }

      const insertResult = await adminClient
         .from('sources')
         .insert({
            name: sanitizedName,
            slug,
            is_active: true,
         })
         .select('id, name, slug');

      if (insertResult.error) {
         console.error('Error creating source:', insertResult.error);
         // Check if it's a duplicate key error
         if (insertResult.error.code === '23505' || insertResult.error.message?.includes('duplicate') || insertResult.error.message?.includes('unique')) {
            // Try to get the existing source
            const { data: existingSource } = await adminClient.from('sources').select('id, name, slug').eq('slug', slug).limit(1);

            if (existingSource && existingSource.length > 0) {
               return createSuccessResponse(existingSource[0], 200);
            }
         }
         return createErrorResponse(insertResult.error, 500, 'POST /api/sources - insert');
      }

      if (!insertResult.data || insertResult.data.length === 0) {
         return createErrorResponse(new Error('Failed to create source: no data returned'), 500, 'POST /api/sources - insert');
      }

      const newSource = insertResult.data[0];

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
