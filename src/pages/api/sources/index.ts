export const prerender = false;

import type { APIRoute } from 'astro';
import { supabase } from '../../../db/supabase';
import { isAdmin, getAuthenticatedUser, getAuthenticatedSupabase } from '../../../lib/auth';
import { csrfProtection } from '../../../lib/csrf';
import { apiRateLimit } from '../../../lib/ratelimit';
import { createErrorResponse, createSuccessResponse, ErrorMessages } from '../../../lib/error-handler';
import { sanitizeString } from '../../../lib/validation';

// GET /api/sources - Public (untuk dropdown)
export const GET: APIRoute = async () => {
   try {
      const { data, error } = await supabase
         .from('sources')
         .select('id, name, slug')
         .eq('is_active', true)
         .order('name');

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
      const body = await context.request.json();
      const { name } = body;

      if (!name || typeof name !== 'string' || name.trim().length === 0) {
         return createErrorResponse('Source name is required', 400, 'POST /api/sources');
      }

      const sanitizedName = sanitizeString(name.trim());

      if (sanitizedName.length < 2) {
         return createErrorResponse('Source name must be at least 2 characters', 400, 'POST /api/sources');
      }

      // Generate slug from name
      const slug = sanitizedName
         .toLowerCase()
         .replace(/[^a-z0-9]+/g, '-')
         .replace(/(^-|-$)/g, '');

      // Check if source with same name or slug already exists
      const { data: existingSourcesByName } = await authenticatedClient
         .from('sources')
         .select('id, name')
         .ilike('name', sanitizedName)
         .limit(1);
      
      const { data: existingSourcesBySlug } = await authenticatedClient
         .from('sources')
         .select('id, name')
         .eq('slug', slug)
         .limit(1);
      
      const existingSource = (existingSourcesByName && existingSourcesByName.length > 0) 
         ? existingSourcesByName[0] 
         : (existingSourcesBySlug && existingSourcesBySlug.length > 0) 
            ? existingSourcesBySlug[0] 
            : null;

      if (existingSource) {
         // Return existing source ID
         return createSuccessResponse(existingSource, 200);
      }

      // Create new source
      const { data: newSource, error: sourceError } = await authenticatedClient
         .from('sources')
         .insert({
            name: sanitizedName,
            slug,
            is_active: true,
         })
         .select()
         .single();

      if (sourceError) {
         return createErrorResponse(sourceError, 500, 'POST /api/sources - insert');
      }

      return createSuccessResponse(newSource, 201);
   } catch (error) {
      return createErrorResponse(error, 500, 'POST /api/sources');
   }
};

