// Author-related helper functions
import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';
import sql from '../lib/db'; // Changed from supabase
import { parseSocialLinks } from './utils';

export function cn(...inputs: ClassValue[]) {
   return twMerge(clsx(inputs));
}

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
   const authors = await sql<Author[]>`
      SELECT * FROM authors
      WHERE slug = ${slug} AND is_active = true
      LIMIT 1
   `;
   const author = authors[0];
   if (!author) return null;
   return { ...author, social_links: parseSocialLinks(author.social_links) || undefined };
}

/**
 * Get author by ID
 */
export async function getAuthorById(id: number): Promise<Author | null> {
   const authors = await sql<Author[]>`
      SELECT * FROM authors
      WHERE id = ${id}
      LIMIT 1
   `;
   const author = authors[0];
   if (!author) return null;
   return { ...author, social_links: parseSocialLinks(author.social_links) || undefined };
}

/**
 * Get all active authors with article counts
 */
export async function getAllAuthors(): Promise<AuthorWithStats[]> {
   // Optimized with a single join to get published article counts
   const authors = await sql<AuthorWithStats[]>`
      SELECT 
         a.*, 
         COUNT(art.id) FILTER (WHERE art.status = 'published') as article_count
      FROM authors a
      LEFT JOIN articles art ON art.author_id = a.id
      WHERE a.is_active = true
      GROUP BY a.id, a.name, a.slug, a.email, a.bio, a.photo_url, a.credentials, a.job_title, a.social_links, a.expertise_areas, a.is_active, a.created_at, a.updated_at
      ORDER BY a.name ASC
   `;

   // Ensure article_count is a number
   return authors.map((author) => ({
      ...author,
      article_count: Number(author.article_count || 0),
      social_links: parseSocialLinks(author.social_links) || undefined,
   }));
}

/**
 * Get articles by author
 */
export async function getAuthorArticles(authorId: number, limit: number = 10, offset: number = 0) {
   // Fetch articles and total count in parallel
   const [articles, totalResult] = await Promise.all([
      sql`
         SELECT 
            a.id, a.title, a.slug, a.summary, a.thumbnail_url, a.published_at, a.created_at, a.views_count,
            json_build_object('id', c.id, 'name', c.name, 'slug', c.slug) as categories
         FROM articles a
         LEFT JOIN categories c ON c.id = a.category_id
         WHERE a.author_id = ${authorId} AND a.status = 'published'
         ORDER BY a.published_at DESC
         LIMIT ${limit} OFFSET ${offset}
      `,
      sql`
         SELECT COUNT(*) as total 
         FROM articles 
         WHERE author_id = ${authorId} AND status = 'published'
      `,
   ]);

   return {
      articles: articles || [],
      total: Number(totalResult[0]?.total || 0),
   };
}

/**
 * Create new author
 */
export async function createAuthor(authorData: Partial<Author>) {
   const columns = Object.keys(authorData);
   if (columns.length === 0) return null;

   const result = await sql`
      INSERT INTO authors ${sql(authorData, columns as any)}
      RETURNING *
   `;

   return result[0];
}

/**
 * Update author
 */
export async function updateAuthor(id: number, authorData: Partial<Author>) {
   const columns = Object.keys(authorData);
   if (columns.length === 0) return null;

   const result = await sql`
      UPDATE authors 
      SET ${sql(authorData, columns as any)}, updated_at = NOW()
      WHERE id = ${id}
      RETURNING *
   `;

   return result[0];
}

/**
 * Delete author (soft delete by setting is_active to false)
 */
export async function deleteAuthor(id: number) {
   await sql`
      UPDATE authors 
      SET is_active = false, updated_at = NOW() 
      WHERE id = ${id}
   `;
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
   const result = await sql`
      SELECT id FROM authors 
      WHERE slug = ${slug}
      ${excludeId ? sql`AND id != ${excludeId}` : sql``}
      LIMIT 1
   `;
   return result.length === 0;
}
