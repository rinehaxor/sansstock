import type { APIRoute } from 'astro';
import { supabase } from '../../../db/supabase';

export const POST: APIRoute = async ({ request, cookies }) => {
   try {
      // Verify authentication
      const accessToken = cookies.get('sb-access-token')?.value;
      if (!accessToken) {
         return new Response(JSON.stringify({ error: 'Unauthorized' }), {
            status: 401,
            headers: { 'Content-Type': 'application/json' },
         });
      }

      const body = await request.json();

      // Validate required fields
      if (!body.name || !body.slug) {
         return new Response(JSON.stringify({ error: 'Name and slug are required' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
         });
      }

      // Check if slug is unique
      const { data: existing } = await supabase.from('authors').select('id').eq('slug', body.slug).single();

      if (existing) {
         return new Response(JSON.stringify({ error: 'Slug already exists' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
         });
      }

      // Insert author
      const { data, error } = await supabase
         .from('authors')
         .insert([
            {
               name: body.name,
               slug: body.slug,
               email: body.email || null,
               bio: body.bio || null,
               job_title: body.job_title || null,
               photo_url: body.photo_url || null,
               credentials: body.credentials || null,
               expertise_areas: body.expertise_areas || null,
               social_links: body.social_links || null,
               is_active: body.is_active !== false,
            },
         ])
         .select()
         .single();

      if (error) {
         console.error('Error creating author:', error);
         return new Response(JSON.stringify({ error: error.message }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' },
         });
      }

      return new Response(JSON.stringify(data), {
         status: 201,
         headers: { 'Content-Type': 'application/json' },
      });
   } catch (error) {
      console.error('Error:', error);
      return new Response(JSON.stringify({ error: 'Internal server error' }), {
         status: 500,
         headers: { 'Content-Type': 'application/json' },
      });
   }
};

export const GET: APIRoute = async ({ cookies }) => {
   try {
      // Verify authentication
      const accessToken = cookies.get('sb-access-token')?.value;
      if (!accessToken) {
         return new Response(JSON.stringify({ error: 'Unauthorized' }), {
            status: 401,
            headers: { 'Content-Type': 'application/json' },
         });
      }

      const { data, error } = await supabase.from('authors').select('*').order('name');

      if (error) {
         return new Response(JSON.stringify({ error: error.message }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' },
         });
      }

      return new Response(JSON.stringify(data), {
         status: 200,
         headers: { 'Content-Type': 'application/json' },
      });
   } catch (error) {
      console.error('Error:', error);
      return new Response(JSON.stringify({ error: 'Internal server error' }), {
         status: 500,
         headers: { 'Content-Type': 'application/json' },
      });
   }
};
