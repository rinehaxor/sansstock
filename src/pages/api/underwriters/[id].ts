export const prerender = false;

import type { APIRoute } from 'astro';
import sql from '../../../lib/db';
import { isAdmin } from '../../../lib/auth';
import { csrfProtection } from '../../../lib/csrf';
import { apiRateLimit } from '../../../lib/ratelimit';
import { createErrorResponse, createSuccessResponse, createValidationErrorResponse, ErrorMessages } from '../../../lib/error-handler';
import { safeValidateAndSanitize, underwriterSchema } from '../../../lib/validation';

function parseUnderwriterId(id: string | undefined): number | null {
   if (!id) {
      return null;
   }

   const parsed = Number.parseInt(id, 10);
   return Number.isNaN(parsed) ? null : parsed;
}

export const GET: APIRoute = async (context) => {
   const underwriterId = parseUnderwriterId(context.params.id);
   if (underwriterId === null) {
      return createErrorResponse(ErrorMessages.INVALID_INPUT, 400, 'GET /api/underwriters/[id]');
   }

   const includeIpos = context.url.searchParams.get('include_ipos') === 'true';

   // Admin check only if not public include_ipos
   if (!includeIpos) {
      const admin = await isAdmin(context);
      if (!admin) {
         return createErrorResponse(ErrorMessages.FORBIDDEN, 403, 'GET /api/underwriters/[id]');
      }
   }

   try {
      let data;
      if (includeIpos) {
         const underwriters = await sql`
            SELECT 
               u.*,
               (
                  SELECT COALESCE(json_agg(item), '[]'::json)
                  FROM (
                     SELECT 
                        il.id, il.ticker_symbol, il.company_name, il.ipo_date, il.ipo_price,
                        (
                           SELECT COALESCE(json_agg(m), '[]'::json)
                           FROM ipo_performance_metrics m
                           WHERE m.ipo_listing_id = il.id
                        ) as ipo_performance_metrics
                     FROM ipo_underwriters iu
                     JOIN ipo_listings il ON iu.ipo_listing_id = il.id
                     WHERE iu.underwriter_id = u.id
                  ) item
               ) as ipo_underwriters
            FROM underwriters u
            WHERE u.id = ${underwriterId}
         `;
         data = underwriters[0];
      } else {
         const underwriters = await sql`
            SELECT id, name, created_at, updated_at 
            FROM underwriters 
            WHERE id = ${underwriterId}
         `;
         data = underwriters[0];
      }

      if (!data) {
         return createErrorResponse(ErrorMessages.NOT_FOUND, 404, 'GET /api/underwriters/[id]');
      }

      return createSuccessResponse(data);
   } catch (err) {
      console.error('[GET /api/underwriters/[id]] Error:', err);
      return createErrorResponse(err, 500, 'GET /api/underwriters/[id]');
   }
};

export const PUT: APIRoute = async (context) => {
   const rateLimitError = apiRateLimit(context);
   if (rateLimitError) {
      return rateLimitError;
   }

   const csrfError = csrfProtection(context);
   if (csrfError) {
      return csrfError;
   }

   const admin = await isAdmin(context);
   if (!admin) {
      return createErrorResponse(ErrorMessages.FORBIDDEN, 403, 'PUT /api/underwriters/[id]');
   }

   const underwriterId = parseUnderwriterId(context.params.id);
   if (underwriterId === null) {
      return createErrorResponse(ErrorMessages.INVALID_INPUT, 400, 'PUT /api/underwriters/[id]');
   }

   try {
      const body = await context.request.json();
      const validationResult = safeValidateAndSanitize(underwriterSchema, body);

      if (!validationResult.success) {
         return createValidationErrorResponse(validationResult.error.errors);
      }

      const { name } = validationResult.data;

      const result = await sql`
         UPDATE underwriters
         SET name = ${name}, updated_at = NOW()
         WHERE id = ${underwriterId}
         RETURNING *
      `;

      const data = result[0];

      if (!data) {
         return createErrorResponse(ErrorMessages.NOT_FOUND, 404, 'PUT /api/underwriters/[id]');
      }

      return createSuccessResponse(data);
   } catch (err) {
      console.error('[PUT /api/underwriters/[id]] Error:', err);
      return createErrorResponse(err, 500, 'PUT /api/underwriters/[id]');
   }
};

export const DELETE: APIRoute = async (context) => {
   const rateLimitError = apiRateLimit(context);
   if (rateLimitError) {
      return rateLimitError;
   }

   const csrfError = csrfProtection(context);
   if (csrfError) {
      return csrfError;
   }

   const admin = await isAdmin(context);
   if (!admin) {
      return createErrorResponse(ErrorMessages.FORBIDDEN, 403, 'DELETE /api/underwriters/[id]');
   }

   const underwriterId = parseUnderwriterId(context.params.id);
   if (underwriterId === null) {
      return createErrorResponse(ErrorMessages.INVALID_INPUT, 400, 'DELETE /api/underwriters/[id]');
   }

   try {
      // Usage check
      const usage = await sql`
         SELECT id FROM ipo_underwriters WHERE underwriter_id = ${underwriterId} LIMIT 1
      `;

      if (usage.length > 0) {
         return createErrorResponse(ErrorMessages.IN_USE, 400, 'DELETE /api/underwriters/[id] - in use');
      }

      const result = await sql`
         DELETE FROM underwriters WHERE id = ${underwriterId}
         RETURNING id
      `;

      if (result.length === 0) {
         return createErrorResponse(ErrorMessages.NOT_FOUND, 404, 'DELETE /api/underwriters/[id]');
      }

      return createSuccessResponse({ success: true });
   } catch (err) {
      console.error('[DELETE /api/underwriters/[id]] Error:', err);
      return createErrorResponse(err, 500, 'DELETE /api/underwriters/[id]');
   }
};
