import sql from './db';

/**
 * Related articles ranked by relevance, then recency:
 *   - shared emiten/ticker tag (tag slug matches an emiten.tag_slug): 20 each
 *   - any other shared tag: 5 each
 *   - same category: 2
 * Only articles sharing at least a tag or the category are returned, so a ticker story is
 * followed by other stories on the same ticker before generic category news.
 */
export async function getRelatedArticles(
   currentArticleId: number,
   categoryId: number | null,
   tagIds: number[],
   { limit = 3, excludeIds = [] as number[] } = {},
): Promise<any[]> {
   const validTagIds = tagIds.filter((id) => typeof id === 'number' && !isNaN(id));
   const tagIdsParam = validTagIds.length > 0 ? validTagIds : [-1];
   const catIdParam = categoryId ?? -1;
   const excludeParam = [currentArticleId, ...excludeIds.filter((id) => typeof id === 'number')];

   return sql<any[]>`
      WITH tag_matches AS (
         SELECT
            at.article_id,
            SUM(CASE WHEN e.ticker IS NOT NULL THEN 20 ELSE 5 END) AS tag_score
         FROM article_tags at
         JOIN tags t ON t.id = at.tag_id
         LEFT JOIN emiten e ON e.tag_slug = t.slug
         WHERE at.tag_id = ANY(${tagIdsParam})
         GROUP BY at.article_id
      )
      SELECT
         a.id, a.title, a.slug, a.summary, a.thumbnail_url, a.published_at,
         json_build_object('id', c.id, 'name', c.name, 'slug', c.slug) as categories,
         m.alt_text as thumbnail_alt,
         COALESCE(tm.tag_score, 0) + (CASE WHEN a.category_id = ${catIdParam} THEN 2 ELSE 0 END) AS score
      FROM articles a
      JOIN categories c ON c.id = a.category_id
      LEFT JOIN media_metadata m ON m.file_url = a.thumbnail_url
      LEFT JOIN tag_matches tm ON tm.article_id = a.id
      WHERE a.status = 'published'
         AND a.id <> ALL(${excludeParam})
         AND (tm.article_id IS NOT NULL OR a.category_id = ${catIdParam})
      ORDER BY score DESC, a.published_at DESC
      LIMIT ${limit}
   `;
}
