import { Response } from 'express';
import fs from 'fs';
import path from 'path';
import { AuthenticatedRequest } from '../middleware/auth.js';
import { getSupabaseAdmin } from '../lib/supabase.js';
import { isMissingSchemaError, sendSafeDbError, writeAuditLog } from '../utils/supabaseHelpers.js';
import { isValidSlug } from '../utils/validation.js';

const DATA_FILE = fs.existsSync(path.resolve(process.cwd(), 'data/routes.json'))
  ? path.resolve(process.cwd(), 'data/routes.json')
  : path.resolve(process.cwd(), 'backend/data/routes.json');

let cachedRoutes: Record<string, unknown>[] = [];

function loadRoutesFromFile(): Record<string, unknown>[] {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const data = fs.readFileSync(DATA_FILE, 'utf-8');
      cachedRoutes = JSON.parse(data);
      return cachedRoutes;
    }
  } catch (err) {
    console.warn('[RoutesController] Could not read routes.json, using cache:', err);
  }
  return cachedRoutes;
}

loadRoutesFromFile();

const ALLOWED_STATUSES = new Set(['published', 'draft']);

function sanitizeRoutePayload(raw: Record<string, unknown>) {
  const slug = String(raw.slug || '')
    .trim()
    .toLowerCase()
    .replace(/^\/+|\/+$/g, '');
  const fromCity = String(raw.fromCity || raw.from_city || '').trim();
  const toCity = String(raw.toCity || raw.to_city || '').trim();
  const state = typeof raw.state === 'string' ? raw.state.trim() : '';
  const distanceKm = Math.max(1, Number(raw.distanceKm ?? raw.distance_km ?? 300) || 300);
  const transitTime = String(raw.transitTime ?? raw.transit_time ?? '1–2 Days').trim();
  const status = ALLOWED_STATUSES.has(String(raw.status))
    ? (String(raw.status) as 'published' | 'draft')
    : 'published';
  const sitemapStatus = raw.sitemapStatus !== false && raw.sitemap_status !== false;

  const config =
    raw.config && typeof raw.config === 'object'
      ? (raw.config as Record<string, unknown>)
      : {
          heroHeading: raw.heroHeading || `${fromCity} to ${toCity} Transport Service`,
          heroSubheading: raw.heroSubheading || `Reliable FTL & PTL Trucking from ${fromCity} to ${toCity}`,
          seoTitle: raw.seoTitle || `${fromCity} to ${toCity} Transport Service | Shree Krishna Transport`,
          metaDescription:
            raw.metaDescription ||
            `Book verified commercial trucks from ${fromCity} to ${toCity}. FTL, PTL & Container options with GST billing.`,
          h1: raw.h1 || `${fromCity} to ${toCity} Transport Service`,
          priceEstimates: Array.isArray(raw.priceEstimates) ? raw.priceEstimates : [],
          truckTypes: Array.isArray(raw.truckTypes) ? raw.truckTypes : [],
          industries: Array.isArray(raw.industries) ? raw.industries : [],
          materialsTransported: Array.isArray(raw.materialsTransported) ? raw.materialsTransported : [],
          faqItems: Array.isArray(raw.faqItems) ? raw.faqItems : [],
          aboutContent: raw.aboutContent && typeof raw.aboutContent === 'object' ? raw.aboutContent : undefined,
        };

  return {
    slug,
    fromCity,
    toCity,
    state,
    distanceKm,
    transitTime,
    status,
    sitemapStatus,
    config,
  };
}

export const getAllRoutes = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  const includeDrafts = req.query.includeDrafts === 'true' && req.user?.role === 'admin';
  const db = getSupabaseAdmin();

  if (db) {
    let query = db
      .from('corridors')
      .select('*')
      .order('from_city', { ascending: true })
      .order('to_city', { ascending: true });

    if (!includeDrafts) {
      query = query.eq('status', 'published');
    }

    const { data, error } = await query;
    if (!error && data && data.length > 0) {
      const normalized = data.map((row: Record<string, unknown>) => ({
        id: row.id,
        slug: row.slug,
        fromCity: row.from_city,
        toCity: row.to_city,
        state: row.state,
        distanceKm: row.distance_km,
        transitTime: row.transit_time,
        status: row.status,
        sitemapStatus: row.sitemap_status,
        ...(row.config as Record<string, unknown> | undefined),
        updatedAt: row.updated_at,
      }));
      res.status(200).json({ success: true, source: 'database', count: normalized.length, data: normalized });
      return;
    }

    if (error && !isMissingSchemaError(error)) {
      console.warn('[RoutesController DB fallback]:', error.message);
    }
  }

  const routes = loadRoutesFromFile();
  const filtered = includeDrafts ? routes : routes.filter((r) => r.status === 'published');
  res.status(200).json({ success: true, source: 'file', count: filtered.length, data: filtered });
};

export const getRouteBySlug = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  const slug = String(req.params.slug || '');
  if (!slug) {
    res.status(400).json({ success: false, message: 'Route slug parameter is required.' });
    return;
  }

  const normalized = slug.toLowerCase().replace(/^\/+|\/+$/g, '');
  if (!isValidSlug(normalized)) {
    res.status(400).json({ success: false, message: 'Invalid route slug format.' });
    return;
  }
  const isAdmin = req.user?.role === 'admin';
  const db = getSupabaseAdmin();

  if (db) {
    const { data, error } = await db
      .from('corridors')
      .select('*')
      .or(`slug.eq.${normalized},slug.eq.${normalized}-transport`)
      .maybeSingle();

    if (!error && data) {
      if (data.status !== 'published' && !isAdmin) {
        res.status(404).json({ success: false, message: `Route '${slug}' not found` });
        return;
      }
      res.status(200).json({
        success: true,
        data: {
          id: data.id,
          slug: data.slug,
          fromCity: data.from_city,
          toCity: data.to_city,
          state: data.state,
          distanceKm: data.distance_km,
          transitTime: data.transit_time,
          status: data.status,
          sitemapStatus: data.sitemap_status,
          ...(data.config as Record<string, unknown> | undefined),
        },
      });
      return;
    }
  }

  const routes = loadRoutesFromFile();
  const route = routes.find(
    (r) =>
      String(r.slug || '').toLowerCase() === normalized ||
      String(r.slug || '').toLowerCase() === `${normalized}-transport`
  );

  if (!route || (route.status !== 'published' && !isAdmin)) {
    res.status(404).json({ success: false, message: `Route '${slug}' not found` });
    return;
  }

  res.status(200).json({ success: true, data: route });
};

export const upsertRoute = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  const clean = sanitizeRoutePayload((req.body || {}) as Record<string, unknown>);
  if (!clean.slug || !isValidSlug(clean.slug) || !clean.fromCity || !clean.toCity) {
    res.status(400).json({
      success: false,
      message: 'Valid slug, fromCity, and toCity are mandatory.',
    });
    return;
  }

  const db = getSupabaseAdmin();
  if (!db) {
    res.status(503).json({ success: false, message: 'Database is unavailable.' });
    return;
  }

  const dbPayload = {
    slug: clean.slug,
    from_city: clean.fromCity,
    to_city: clean.toCity,
    state: clean.state || null,
    distance_km: clean.distanceKm,
    transit_time: clean.transitTime,
    status: clean.status,
    sitemap_status: clean.sitemapStatus,
    config: clean.config,
    updated_at: new Date().toISOString(),
  };

  const { data, error } = await db
    .from('corridors')
    .upsert(dbPayload, { onConflict: 'slug' })
    .select('*')
    .single();

  if (error) {
    if (isMissingSchemaError(error)) {
      res.status(503).json({
        success: false,
        message: 'Corridors table not migrated yet. Run supabase/migrations/002_platform_upgrade.sql in Supabase.',
      });
      return;
    }
    sendSafeDbError(res, error, 'Could not save corridor configuration.', 400, 'Routes Upsert');
    return;
  }

  await writeAuditLog({
    adminId: req.user?.id,
    adminEmail: req.user?.email,
    entityType: 'corridor',
    entityId: clean.slug,
    action: 'upsert_corridor',
    afterData: dbPayload,
  });

  res.status(200).json({
    success: true,
    message: `Route '${clean.slug}' saved to database`,
    data,
  });
};

export const deleteRoute = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  const slug = String(req.params.slug || '').trim().toLowerCase();
  if (!slug || !isValidSlug(slug)) {
    res.status(400).json({ success: false, message: 'Valid route slug parameter is required to delete.' });
    return;
  }

  const db = getSupabaseAdmin();
  if (!db) {
    res.status(503).json({ success: false, message: 'Database is unavailable.' });
    return;
  }

  const { data, error } = await db
    .from('corridors')
    .delete()
    .eq('slug', slug)
    .select('slug')
    .maybeSingle();

  if (error) {
    sendSafeDbError(res, error, 'Could not delete corridor.', 400, 'Routes Delete');
    return;
  }

  if (!data) {
    res.status(404).json({ success: false, message: `Route '${slug}' not found.` });
    return;
  }

  await writeAuditLog({
    adminId: req.user?.id,
    adminEmail: req.user?.email,
    entityType: 'corridor',
    entityId: slug,
    action: 'delete_corridor',
  });

  res.status(200).json({
    success: true,
    message: `Route '${slug}' deleted successfully`,
  });
};

export const seedCorridors = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  const items = Array.isArray(req.body?.routes) ? req.body.routes : [];
  if (items.length === 0) {
    res.status(400).json({ success: false, message: 'Provide an array of routes to seed.' });
    return;
  }

  const db = getSupabaseAdmin();
  if (!db) {
    res.status(503).json({ success: false, message: 'Database is unavailable.' });
    return;
  }

  const rows = items
    .map((item: Record<string, unknown>) => sanitizeRoutePayload(item))
    .filter((c: ReturnType<typeof sanitizeRoutePayload>) => c.slug && c.fromCity && c.toCity)
    .map((clean: ReturnType<typeof sanitizeRoutePayload>) => ({
      slug: clean.slug,
      from_city: clean.fromCity,
      to_city: clean.toCity,
      state: clean.state || null,
      distance_km: clean.distanceKm,
      transit_time: clean.transitTime,
      status: clean.status,
      sitemap_status: clean.sitemapStatus,
      config: clean.config,
      updated_at: new Date().toISOString(),
    }));

  const { error } = await db.from('corridors').upsert(rows, { onConflict: 'slug' });
  if (error) {
    if (isMissingSchemaError(error)) {
      res.status(503).json({
        success: false,
        message: 'Corridors table not migrated yet. Run supabase/migrations/002_platform_upgrade.sql first.',
      });
      return;
    }
    sendSafeDbError(res, error, 'Could not seed corridors to database.', 400, 'Routes Seed');
    return;
  }

  await writeAuditLog({
    adminId: req.user?.id,
    adminEmail: req.user?.email,
    entityType: 'corridor',
    entityId: 'bulk-seed',
    action: 'seed_corridors',
    afterData: { count: rows.length },
  });

  res.status(200).json({
    success: true,
    message: `Synced ${rows.length} corridors to database.`,
    count: rows.length,
  });
};

export const getSitemapXml = async (_req: AuthenticatedRequest, res: Response): Promise<void> => {
  const baseUrl = 'https://www.shree-krishna-transport.org';
  const staticPaths = [
    '/',
    '/about',
    '/book-truck',
    '/routes',
    '/track',
    '/requirement-request',
    '/register-truck',
    '/contact',
    '/blog',
    '/terms-and-conditions',
    '/privacy-policy',
    '/cancellation-refund-policy',
  ];

  let routeSlugs: string[] = [];
  const db = getSupabaseAdmin();

  if (db) {
    const { data, error } = await db
      .from('corridors')
      .select('slug, sitemap_status, status')
      .eq('status', 'published');

    if (!error && data && data.length > 0) {
      routeSlugs = data
        .filter((r: { sitemap_status?: boolean }) => r.sitemap_status !== false)
        .map((r: { slug: string }) => r.slug);
    }
  }

  if (routeSlugs.length === 0) {
    routeSlugs = loadRoutesFromFile()
      .filter((r) => r.status === 'published' && r.sitemapStatus !== false)
      .map((r) => String(r.slug || ''));
  }

  const today = new Date().toISOString().split('T')[0];
  const entries = [
    ...staticPaths.map((p) => `<url><loc>${baseUrl}${p}</loc><lastmod>${today}</lastmod></url>`),
    ...routeSlugs
      .filter(Boolean)
      .map((s) => `<url><loc>${baseUrl}/${encodeURIComponent(s)}</loc><lastmod>${today}</lastmod></url>`),
  ];

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.join('\n')}\n</urlset>`;
  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.status(200).send(xml);
};
