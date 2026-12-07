import { Router } from 'express';
import {
  getAllRoutes,
  getRouteBySlug,
  getSitemapXml,
  upsertRoute,
  deleteRoute,
  seedCorridors,
} from '../controllers/routes.controller.js';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { optionalAuth, requireAuth, requireRole } from '../middleware/auth.js';

const router = Router();

router.get('/', optionalAuth, asyncHandler(getAllRoutes));
router.get('/sitemap.xml', asyncHandler(getSitemapXml));
router.post('/seed', requireAuth, requireRole('admin'), asyncHandler(seedCorridors));
router.get('/:slug', optionalAuth, asyncHandler(getRouteBySlug));
router.post('/', requireAuth, requireRole('admin'), asyncHandler(upsertRoute));
router.put('/:slug', requireAuth, requireRole('admin'), asyncHandler(upsertRoute));
router.delete('/:slug', requireAuth, requireRole('admin'), asyncHandler(deleteRoute));

export default router;
