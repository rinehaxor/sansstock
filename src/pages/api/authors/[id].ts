import type { APIRoute } from 'astro';
import { supabase } from '../../../db/supabase';

export const GET: APIRoute = async ({ params, cookies }) => {
   try {
      const accessToken = cookies.get('sb-access-token')?.value;
      if (!accessToken) {
         return new Response(JSON.stringify({ error: 'Unauthorized' }), {
            status: 401,
            headers: { 'Content-Type': 'application/json' },
         });
      }

      const { id } = params;
      const { data, error } = await supabase.from('authors').select('*').eq('id', id).single();

      if (error || !data) {
         return new Response(JSON.stringify({ error: 'Author not found' }), {
            status: 404,
            headers: { 'Content-Type': 'application/json' },
         });
      }

      return new Response(JSON.stringify(data), {
         status: 200,
         headers: { 'Content-Type': 'application/json' },
      });
   } catch (error) {
      return new Response(JSON.stringify({ error: 'Internal server error' }), {
         status: 500,
         headers: { 'Content-Type': 'application/json' },
      });
   }
};

export const PUT: APIRoute = async ({ params, request, cookies }) => {
   try {
      const accessToken = cookies.get('sb-access-token')?.value;
      if (!accessToken) {
         return new Response(JSON.stringify({ error: 'Unauthorized' }), {
            status: 401,
            headers: { 'Content-Type': 'application/json' },
         });
      }

      const { id } = params;
      const body = await request.json();

      // Check if slug is unique (excluding current author)
      if (body.slug) {
         const { data: existing } = await supabase.from('authors').select('id').eq('slug', body.slug).neq('id', id).single();

         if (existing) {
            return new Response(JSON.stringify({ error: 'Slug already exists' }), {
               status: 400,
               headers: { 'Content-Type': 'application/json' },
            });
         }
      }

      const { data, error } = await supabase
         .from('authors')
         .update({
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
         })
         .eq('id', id)
         .select()
         .single();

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
      return new Response(JSON.stringify({ error: 'Internal server error' }), {
         status: 500,
         headers: { 'Content-Type': 'application/json' },
      });
   }
};

export const DELETE: APIRoute = async ({ params, cookies }) => {
   try {
      const accessToken = cookies.get('sb-access-token')?.value;
      if (!accessToken) {
         return new Response(JSON.stringify({ error: 'Unauthorized' }), {
            status: 401,
            headers: { 'Content-Type': 'application/json' },
         });
      }

      const { id } = params;

      // Soft delete by setting is_active to false
      const { error } = await supabase.from('authors').update({ is_active: false }).eq('id', id);

      if (error) {
         return new Response(JSON.stringify({ error: error.message }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' },
         });
      }

      return new Response(JSON.stringify({ success: true }), {
         status: 200,
         headers: { 'Content-Type': 'application/json' },
      });
   } catch (error) {
      return new Response(JSON.stringify({ error: 'Internal server error' }), {
         status: 500,
         headers: { 'Content-Type': 'application/json' },
      });
   }
};
