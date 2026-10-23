import sql from './db';

// Editor picks (featured = true) only hold the headline slot while they are fresh; after this
// window the slot falls back to the newest articles so the homepage never shows a months-old
// headline above newer news.
export const FEATURED_MAX_AGE_DAYS = 7;

/**
 * Homepage headline articles: fresh editor picks first (newest first), topped up with the
 * latest published articles. Shared by FeaturedNews and the homepage LCP preload so both
 * always agree on which article is the headline.
 */
export async function getHomepageHeadlines(limit = 3): Promise<any[]> {
   return sql<any[]>`
      SELECT
         a.id, a.title, a.slug, a.summary, a.thumbnail_url, a.published_at,
         json_build_object('id', c.id, 'name', c.name, 'slug', c.slug) as categories,
         m.alt_text as thumbnail_alt
      FROM articles a
      LEFT JOIN categories c ON c.id = a.category_id
      LEFT JOIN media_metadata m ON m.file_url = a.thumbnail_url
      WHERE a.status = 'published'
      ORDER BY
         (a.featured = true AND a.published_at > NOW() - INTERVAL '1 day' * ${FEATURED_MAX_AGE_DAYS}) DESC,
         a.published_at DESC
      LIMIT ${limit}
   `;
}
