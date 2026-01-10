import type { APIRoute } from 'astro';
import { supabase } from '../../../db/supabase';

export const GET: APIRoute = async () => {
   try {
      const { data, error } = await supabase.from('ads').select('*').order('created_at', { ascending: false });

      if (error) throw error;

      return new Response(JSON.stringify(data), {
         status: 200,
         headers: { 'Content-Type': 'application/json' },
      });
   } catch (error) {
      return new Response(JSON.stringify({ error: 'Failed to fetch ads' }), {
         status: 500,
         headers: { 'Content-Type': 'application/json' },
      });
   }
};

export const POST: APIRoute = async ({ request }) => {
   try {
      const body = await request.json();
      const { name, position, location, ad_code } = body;

      const { data, error } = await supabase
         .from('ads')
         .insert([{ name, position, location: location || 'all', ad_code, is_active: true }])
         .select()
         .single();

      if (error) throw error;

      return new Response(JSON.stringify(data), {
         status: 201,
         headers: { 'Content-Type': 'application/json' },
      });
   } catch (error) {
      return new Response(JSON.stringify({ error: 'Failed to create ad' }), {
         status: 500,
         headers: { 'Content-Type': 'application/json' },
      });
   }
};
