import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase } from '../db/supabase';

/**
 * Generate a unique slug by appending a number if the slug already exists
 * @param baseSlug - The base slug to check
 * @param excludeId - Optional article ID to exclude from check (for updates)
 * @param client - Optional Supabase client (defaults to public client)
 * @returns A unique slug
 */
export async function generateUniqueSlug(
   baseSlug: string,
   excludeId?: number,
   client?: SupabaseClient
): Promise<string> {
   const dbClient = client || supabase;
   let slug = baseSlug;
   let counter = 1;
   const maxAttempts = 100; // Prevent infinite loop

   while (counter <= maxAttempts) {
      // Check if slug exists
      let query = dbClient
         .from('articles')
         .select('id')
         .eq('slug', slug)
         .limit(1);

      // Exclude current article if updating
      if (excludeId) {
         query = query.neq('id', excludeId);
      }

      const { data, error } = await query;

      if (error) {
         console.error('Error checking slug uniqueness:', error);
         // If error, return slug with counter to be safe
         return counter === 1 ? slug : `${baseSlug}-${counter}`;
      }

      // If slug doesn't exist, it's unique
      if (!data || data.length === 0) {
         return slug;
      }

      // Slug exists, try with counter
      counter++;
      slug = `${baseSlug}-${counter}`;
   }

   // Fallback: append timestamp if max attempts reached
   return `${baseSlug}-${Date.now()}`;
}

/**
 * Sanitize and generate slug from title
 */
export function generateSlugFromTitle(title: string): string {
   return title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '')
      .substring(0, 255); // Ensure max length
}

