export const prerender = false;

import type { APIRoute } from 'astro';
import { supabase } from '../../../db/supabase';
import { isAdmin, getAuthenticatedUser, getAuthenticatedSupabase } from '../../../lib/auth';
import { csrfProtection } from '../../../lib/csrf';
import { tagSchema, safeValidateAndSanitize } from '../../../lib/validation';
import { apiRateLimit } from '../../../lib/ratelimit';

// GET /api/tags - Public (semua bisa akses)
export const GET: APIRoute = async ({ url }) => {
   try {
      const searchParams = url.searchParams;
      const search = searchParams.get('search');

      let query = supabase.from('tags').select('id, name, slug, description, created_at').order('name', { ascending: true });

      // Search - sanitize input to prevent SQL injection
      if (search) {
         const sanitizedSearch = search.replace(/[%_\\]/g, '').trim();
         if (sanitizedSearch.length > 0) {
            const escapedSearch = sanitizedSearch.replace(/[%_\\]/g, '\\$&');
            query = query.or(`name.ilike.%${escapedSearch}%,slug.ilike.%${escapedSearch}%,description.ilike.%${escapedSearch}%`);
         }
      }

      const { data, error } = await query;

      if (error) {
         return new Response(JSON.stringify({ error: error.message }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' },
         });
      }

      return new Response(
         JSON.stringify({
            data: data || [],
         }),
         {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
         }
      );
   } catch (error) {
      return new Response(JSON.stringify({ error: error instanceof Error ? error.message : 'Internal server error' }), {
         status: 500,
         headers: { 'Content-Type': 'application/json' },
      });
   }
};

// POST /api/tags - Admin only (RLS enforced)
export const POST: APIRoute = async (context) => {
   // Rate limiting - prevent DDoS
   const rateLimitError = apiRateLimit(context);
   if (rateLimitError) {
      return rateLimitError;
   }

   // CSRF Protection
   const csrfError = csrfProtection(context);
   if (csrfError) {
      return csrfError;
   }

   // Get authenticated Supabase client (will enforce RLS)
   const authenticatedClient = await getAuthenticatedSupabase(context);
   if (!authenticatedClient) {
      return new Response(JSON.stringify({ error: 'Unauthorized - Please login' }), {
         status: 401,
         headers: { 'Content-Type': 'application/json' },
      });
   }

   // Check if user is admin
   const admin = await isAdmin(context);
   if (!admin) {
      return new Response(JSON.stringify({ error: 'Forbidden - Admin access required' }), {
         status: 403,
         headers: { 'Content-Type': 'application/json' },
      });
   }

   try {
      const body = await context.request.json();

      // Support both full schema and simple name-only input
      let name: string;
      let slug: string;
      let description: string | null = null;

      if (body.name && typeof body.name === 'string') {
         // Simple mode: only name provided, auto-generate slug
         name = body.name.trim();
         if (name.length < 2) {
            return new Response(JSON.stringify({ error: 'Tag name must be at least 2 characters' }), {
               status: 400,
               headers: { 'Content-Type': 'application/json' },
            });
         }
         
         // Generate slug from name
         slug = name
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/(^-|-$)/g, '');
         
         description = body.description || null;
      } else {
         // Full validation mode
      const validationResult = safeValidateAndSanitize(tagSchema, body);

      if (!validationResult.success) {
         const errors = validationResult.error.errors.map((err) => `${err.path.join('.')}: ${err.message}`).join(', ');
         return new Response(JSON.stringify({ error: 'Validation failed', details: errors }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
         });
      }

         ({ name, slug, description } = validationResult.data);
      }

      // Sanitize name
      name = name.replace(/[\x00-\x1F\x7F]/g, '').trim();
      if (name.length < 2) {
         return new Response(JSON.stringify({ error: 'Tag name must be at least 2 characters' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
         });
      }

      // Check if tag with same name or slug already exists
      const { data: existingTagByName } = await authenticatedClient
         .from('tags')
         .select('id, name')
         .ilike('name', name)
         .limit(1)
         .maybeSingle();

      const { data: existingTagBySlug } = await authenticatedClient
         .from('tags')
         .select('id, name')
         .eq('slug', slug)
         .limit(1)
         .maybeSingle();

      const existingTag = existingTagByName || existingTagBySlug;

      if (existingTag) {
         // Return existing tag ID
         return new Response(JSON.stringify({ data: existingTag }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
         });
      }

      // Create tag using authenticated client (RLS will enforce policies)
      const { data: tag, error: tagError } = await authenticatedClient
         .from('tags')
         .insert({
            name,
            slug,
            description: description || null,
         })
         .select()
         .single();

      if (tagError) {
         return new Response(JSON.stringify({ error: tagError.message }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' },
         });
      }

      return new Response(JSON.stringify({ data: tag }), {
         status: 201,
         headers: { 'Content-Type': 'application/json' },
      });
   } catch (error) {
      return new Response(JSON.stringify({ error: error instanceof Error ? error.message : 'Internal server error' }), {
         status: 500,
         headers: { 'Content-Type': 'application/json' },
      });
   }
};
