import { Router } from 'express';
import { registerDriver } from '../controllers/driver.controller.js';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { optionalAuth } from '../middleware/auth.js';
import { botCheck } from '../middleware/botCheck.js';
import { validateDriverInput } from '../middleware/validateInput.js';

const router = Router();

router.post('/', optionalAuth, botCheck, validateDriverInput, asyncHandler(registerDriver));

export default router;
