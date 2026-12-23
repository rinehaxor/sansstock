import type { APIRoute } from 'astro';
import { createHash, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import sql from '../../../lib/db';
import { readAutomationKey } from '../../../lib/automation-key';
import { apiRateLimit } from '../../../lib/ratelimit';
import { sanitizeArticleContent, sanitizeText } from '../../../lib/sanitize';
import { generateSlugFromTitle } from '../../../lib/slug-utils';

export const prerender = false;

type DraftQuery = (strings: TemplateStringsArray, ...values: (string | string[])[]) =>
   Promise<{ id: string; status?: string }[]>;

const maxBodyBytes = 256 * 1024;
const referenceUrl = z.string().max(2048).url().refine((value) => {
   if (!URL.canParse(value)) return false;
   const url = new URL(value);
   return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password;
});
const draftSchema = z.object({
   articleId: z.string().uuid(),
   title: z.string().trim().min(1).max(240),
   slug: z.string().max(180).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
   html: z.string().min(1).max(60000),
   description: z.string().trim().min(1).max(320),
   category: z.string().trim().min(1).max(100),
   tags: z.array(z.string().trim().min(1).max(80)).max(20),
   tickers: z.array(z.string().regex(/^[A-Z0-9.-]{1,12}$/)).max(20),
   references: z.array(z.object({ title: z.string().max(500), url: referenceUrl }).strict()).min(1).max(20),
}).strict();

function json(body: object, status: number) {
   return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

function escapeHtml(value: string) {
   return value.replace(/[&<>"']/g, (character) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
   })[character]!);
}

function validToken(request: Request, expectedHash: string) {
   const token = /^Bearer ([a-f0-9]{64})$/i.exec(request.headers.get('authorization') ?? '')?.[1];
   return Boolean(token && timingSafeEqual(createHash('sha256').update(token).digest(), Buffer.from(expectedHash, 'hex')));
}

async function readBody(request: Request) {
   const reader = request.body?.getReader();
   const chunks: Uint8Array[] = [];
   let size = 0;
   if (reader) {
      while (true) {
         const { done, value } = await reader.read();
         if (done) break;
         size += value.byteLength;
         if (size > maxBodyBytes) {
            await reader.cancel();
            return { oversized: true as const };
         }
         chunks.push(value);
      }
   }
   try {
      return { data: JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown };
   } catch {
      return { data: null };
   }
}

export const POST: APIRoute = async (context) => {
   const { request, site, url } = context;
   if (url.protocol !== 'https:') return json({ error: 'HTTPS required' }, 403);

   const rateLimit = apiRateLimit(context);
   if (rateLimit) return rateLimit;

   let expectedHash: string | null;
   try {
      expectedHash = (await readAutomationKey()).hash;
   } catch {
      return json({ error: 'Draft integration unavailable' }, 503);
   }
   const authorId = process.env.EMITENHUB_AUTOMATION_AUTHOR_ID ?? '';
   const fallbackCategory = process.env.EMITENHUB_AUTOMATION_CATEGORY_SLUG ?? '';
   if (!expectedHash || !/^[1-9][0-9]{0,17}$/.test(authorId)) {
      return json({ error: 'Draft integration unavailable' }, 503);
   }
   if (!validToken(request, expectedHash)) return json({ error: 'Unauthorized' }, 401);
   if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
      return json({ error: 'Expected application/json' }, 415);
   }

   try {
      const body = await readBody(request);
      if ('oversized' in body) return json({ error: 'Payload too large' }, 413);
      const parsed = draftSchema.safeParse(body.data);
      if (!parsed.success) return json({ error: 'Invalid draft payload' }, 400);
      const draft = parsed.data;
      if (request.headers.get('idempotency-key') !== 'emitenhub:' + draft.articleId + ':draft') {
         return json({ error: 'Invalid idempotency key' }, 400);
      }
      const title = sanitizeText(draft.title);
      const description = sanitizeText(draft.description);
      const refs = draft.references.length > 1
         ? '<ul>' + draft.references.map(({ title, url }) =>
            '<li><a href="' + escapeHtml(url) + '">' + escapeHtml(title || url) + '</a></li>').join('') + '</ul>'
         : '';
      const content = await sanitizeArticleContent(draft.html);
      if (!title || !description || !content.replace(/<[^>]*>/g, '').trim()) {
         return json({ error: 'Draft content is empty' }, 422);
      }
      const categorySlug = generateSlugFromTitle(draft.category);
      const tagNames = [...new Set([...draft.tags, ...draft.tickers.map((ticker) => ticker.replace(/\.JK$/, ''))]
         .map((name) => name.toLowerCase()))];
      const tagSlugs = [...new Set(tagNames.map(generateSlugFromTitle).filter(Boolean))];
      type DraftResult = { ok: true; id: string; status: string; created: boolean } | { ok: false; error: string; httpStatus: number };
      const result = await sql.begin<DraftResult>(async (tx) => {
         // Postgres.js 3.4 transaction types omit the callable SQL overload.
         const query = tx as unknown as DraftQuery;
         await query`SELECT pg_advisory_xact_lock(hashtextextended(${'emitenhub:draft:' + draft.articleId}, 0))`;
         const [existing] = await query`
            SELECT id::text AS id, status FROM articles WHERE automation_article_id = ${draft.articleId}::uuid
         `;
         if (existing) return { ok: true, id: String(existing.id), status: String(existing.status), created: false };
         const [category] = await query`
            SELECT id FROM categories
            WHERE lower(name) = lower(${draft.category}) OR slug = ${categorySlug} OR slug = ${fallbackCategory}
            ORDER BY CASE WHEN slug = ${categorySlug} THEN 0 WHEN lower(name) = lower(${draft.category}) THEN 1 ELSE 2 END, id
            LIMIT 1
         `;
         if (!category) return { ok: false, error: 'Unknown category', httpStatus: 422 };
         const [author] = await query`SELECT id FROM authors WHERE id = ${authorId}`;
         if (!author) return { ok: false, error: 'Configured author unavailable', httpStatus: 503 };

         const [article] = await query`
            INSERT INTO articles (
               automation_article_id, title, slug, summary, meta_description, content,
               category_id, status, url_original, featured, author_id, published_at
            ) VALUES (
               ${draft.articleId}::uuid, ${title}, ${draft.slug + '-' + draft.articleId}, ${description},
               ${description}, ${content + refs}, ${category.id}, 'draft',
               ${draft.references[0].url}, false, ${author.id}, NULL
            )
            ON CONFLICT (automation_article_id) DO NOTHING
            RETURNING id::text AS id
         `;
         if (!article) {
            const [winner] = await query`
               SELECT id::text AS id, status FROM articles WHERE automation_article_id = ${draft.articleId}::uuid
            `;
            if (!winner) throw new Error('Concurrent draft no longer exists');
            return { ok: true, id: String(winner.id), status: String(winner.status), created: false };
         }
         if (tagNames.length || tagSlugs.length) {
            await query`
               INSERT INTO article_tags (article_id, tag_id)
               SELECT ${article.id}, id FROM tags
               WHERE lower(name) = ANY(${tagNames}::text[]) OR slug = ANY(${tagSlugs}::text[])
               ON CONFLICT DO NOTHING
            `;
         }
         return { ok: true, id: String(article.id), status: 'draft', created: true };
      });
      if (!result.ok) return json({ error: result.error }, result.httpStatus);
      return json({
         externalId: result.id,
         status: result.status,
         editorUrl: site ? new URL('/dashboard/articles/' + result.id + '/edit', site).href : undefined,
      }, result.created ? 201 : 200);
   } catch {
      console.error('[automation] Draft request failed');
      return json({ error: 'Draft request failed' }, 500);
   }
};
