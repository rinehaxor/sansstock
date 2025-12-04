import type { APIRoute } from 'astro';
import { supabase } from '../../../db/supabase';
import { publicRateLimit } from '../../../lib/ratelimit';

// GET /api/ai/data - Get list underwriter dan sektor untuk dropdown
export const GET: APIRoute = async (context) => {
  const rateLimitError = publicRateLimit(context);
  if (rateLimitError) {
    return rateLimitError;
  }

  try {
    const type = context.url.searchParams.get('type'); // 'underwriters' atau 'sectors'

    if (type === 'underwriters') {
      // Fetch all underwriters
      const { data: underwriters, error } = await supabase
        .from('underwriters')
        .select('id, name')
        .order('name', { ascending: true });

      if (error) {
        return new Response(
          JSON.stringify({ error: error.message }),
          { status: 500, headers: { 'Content-Type': 'application/json' } }
        );
      }

      return new Response(
        JSON.stringify({
          success: true,
          data: underwriters || [],
        }),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }
      );
    } else if (type === 'sectors') {
      // Fetch unique sectors from IPO listings
      const { data: ipoListings, error } = await supabase
        .from('ipo_listings')
        .select('general_sector, specific_sector')
        .not('general_sector', 'is', null);

      if (error) {
        return new Response(
          JSON.stringify({ error: error.message }),
          { status: 500, headers: { 'Content-Type': 'application/json' } }
        );
      }

      // Extract unique sectors
      const sectors = new Set<string>();
      ipoListings?.forEach((listing) => {
        if (listing.general_sector) {
          sectors.add(listing.general_sector);
        }
        if (listing.specific_sector) {
          sectors.add(listing.specific_sector);
        }
      });

      const sectorsArray = Array.from(sectors).sort();

      return new Response(
        JSON.stringify({
          success: true,
          data: sectorsArray.map((sector) => ({ name: sector })),
        }),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }
      );
    } else {
      return new Response(
        JSON.stringify({ error: 'Invalid type. Use "underwriters" or "sectors"' }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }
  } catch (error: any) {
    console.error('Error in AI data API:', error);
    return new Response(
      JSON.stringify({
        error: error.message || 'Internal server error',
      }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
};

