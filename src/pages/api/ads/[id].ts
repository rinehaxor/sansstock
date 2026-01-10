import type { APIRoute } from 'astro';
import { supabase } from '../../../db/supabase';

export const GET: APIRoute = async ({ params }) => {
   try {
      const { id } = params;

      const { data, error } = await supabase.from('ads').select('*').eq('id', id).single();

      if (error) throw error;

      return new Response(JSON.stringify(data), {
         status: 200,
         headers: { 'Content-Type': 'application/json' },
      });
   } catch (error) {
      return new Response(JSON.stringify({ error: 'Ad not found' }), {
         status: 404,
         headers: { 'Content-Type': 'application/json' },
      });
   }
};

export const PUT: APIRoute = async ({ params, request }) => {
   try {
      const { id } = params;
      const body = await request.json();

      const { data, error } = await supabase
         .from('ads')
         .update({
            ...body,
            updated_at: new Date().toISOString(),
         })
         .eq('id', id)
         .select()
         .single();

      if (error) throw error;

      return new Response(JSON.stringify(data), {
         status: 200,
         headers: { 'Content-Type': 'application/json' },
      });
   } catch (error) {
      return new Response(JSON.stringify({ error: 'Failed to update ad' }), {
         status: 500,
         headers: { 'Content-Type': 'application/json' },
      });
   }
};

export const DELETE: APIRoute = async ({ params }) => {
   try {
      const { id } = params;

      const { error } = await supabase.from('ads').delete().eq('id', id);

      if (error) throw error;

      return new Response(JSON.stringify({ success: true }), {
         status: 200,
         headers: { 'Content-Type': 'application/json' },
      });
   } catch (error) {
      return new Response(JSON.stringify({ error: 'Failed to delete ad' }), {
         status: 500,
         headers: { 'Content-Type': 'application/json' },
      });
   }
};
