import { Router } from 'express';
import {
  getAllRoutes,
  getRouteBySlug,
  upsertRoute,
  deleteRoute,
} from '../controllers/routes.controller.js';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { optionalAuth, requireAuth, requireRole } from '../middleware/auth.js';

const router = Router();

router.get('/', optionalAuth, asyncHandler(getAllRoutes));
router.get('/:slug', asyncHandler(getRouteBySlug));
router.post('/', requireAuth, requireRole('admin'), asyncHandler(upsertRoute));
router.put('/:slug', requireAuth, requireRole('admin'), asyncHandler(upsertRoute));
router.delete('/:slug', requireAuth, requireRole('admin'), asyncHandler(deleteRoute));

export default router;
