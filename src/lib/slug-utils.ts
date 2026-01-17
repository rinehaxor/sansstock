import sql from './db';

/**
 * Generate a unique slug by appending a number if the slug already exists
 * @param baseSlug - The base slug to check
 * @param excludeId - Optional article ID to exclude from check (for updates)
 * @returns A unique slug
 */
export async function generateUniqueSlug(baseSlug: string, excludeId?: number): Promise<string> {
   let slug = baseSlug;
   let counter = 1;
   const maxAttempts = 100; // Prevent infinite loop

   while (counter <= maxAttempts) {
      // Check if slug exists using PostgreSQL
      let result;
      if (excludeId) {
         result = await sql`
            SELECT id FROM articles WHERE slug = ${slug} AND id != ${excludeId} LIMIT 1
         `;
      } else {
         result = await sql`
            SELECT id FROM articles WHERE slug = ${slug} LIMIT 1
         `;
      }

      // If slug doesn't exist, it's unique
      if (result.length === 0) {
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
