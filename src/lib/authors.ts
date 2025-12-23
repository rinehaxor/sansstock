// Author-related helper functions for database operations
import { supabase } from '../db/supabase';

export interface Author {
   id: number;
   name: string;
   slug: string;
   email?: string;
   bio?: string;
   photo_url?: string;
   credentials?: string[];
   job_title?: string;
   social_links?: {
      linkedin?: string;
      twitter?: string;
      facebook?: string;
      instagram?: string;
   };
   expertise_areas?: string[];
   is_active: boolean;
   created_at: string;
   updated_at: string;
}

export interface AuthorWithStats extends Author {
   article_count?: number;
}

/**
 * Get author by slug
 */
export async function getAuthorBySlug(slug: string): Promise<Author | null> {
   const { data, error } = await supabase.from('authors').select('*').eq('slug', slug).eq('is_active', true).single();

   if (error) {
      console.error('Error fetching author by slug:', error);
      return null;
   }

   return data;
}

/**
 * Get author by ID
 */
export async function getAuthorById(id: number): Promise<Author | null> {
   const { data, error } = await supabase.from('authors').select('*').eq('id', id).single();

   if (error) {
      console.error('Error fetching author by ID:', error);
      return null;
   }

   return data;
}

/**
 * Get all active authors with article counts
 */
export async function getAllAuthors(): Promise<AuthorWithStats[]> {
   const { data: authors, error: authorsError } = await supabase.from('authors').select('*').eq('is_active', true).order('name');

   if (authorsError) {
      console.error('Error fetching authors:', authorsError);
      return [];
   }

   // Get article counts for each author
   const authorsWithStats = await Promise.all(
      (authors || []).map(async (author) => {
         const { count } = await supabase.from('articles').select('*', { count: 'exact', head: true }).eq('author_id', author.id).eq('status', 'published');

         return {
            ...author,
            article_count: count || 0,
         };
      })
   );

   return authorsWithStats;
}

/**
 * Get articles by author
 */
export async function getAuthorArticles(authorId: number, limit: number = 10, offset: number = 0) {
   const { data, error, count } = await supabase
      .from('articles')
      .select(
         `
      id,
      title,
      slug,
      summary,
      thumbnail_url,
      published_at,
      created_at,
      views_count,
      categories:category_id (
        id,
        name,
        slug
      )
    `,
         { count: 'exact' }
      )
      .eq('author_id', authorId)
      .eq('status', 'published')
      .order('published_at', { ascending: false })
      .range(offset, offset + limit - 1);

   if (error) {
      console.error('Error fetching author articles:', error);
      return { articles: [], total: 0 };
   }

   return {
      articles: data || [],
      total: count || 0,
   };
}

/**
 * Create new author
 */
export async function createAuthor(authorData: Partial<Author>) {
   const { data, error } = await supabase.from('authors').insert([authorData]).select().single();

   if (error) {
      console.error('Error creating author:', error);
      throw error;
   }

   return data;
}

/**
 * Update author
 */
export async function updateAuthor(id: number, authorData: Partial<Author>) {
   const { data, error } = await supabase.from('authors').update(authorData).eq('id', id).select().single();

   if (error) {
      console.error('Error updating author:', error);
      throw error;
   }

   return data;
}

/**
 * Delete author (soft delete by setting is_active to false)
 */
export async function deleteAuthor(id: number) {
   const { error } = await supabase.from('authors').update({ is_active: false }).eq('id', id);

   if (error) {
      console.error('Error deleting author:', error);
      throw error;
   }

   return true;
}

/**
 * Generate author slug from name
 */
export function generateAuthorSlug(name: string): string {
   return name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
}

/**
 * Validate author slug uniqueness
 */
export async function isSlugUnique(slug: string, excludeId?: number): Promise<boolean> {
   let query = supabase.from('authors').select('id').eq('slug', slug);

   if (excludeId) {
      query = query.neq('id', excludeId);
   }

   const { data } = await query;
   return !data || data.length === 0;
}
