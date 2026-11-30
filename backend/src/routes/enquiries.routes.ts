import { Router } from 'express';
import { submitEnquiry } from '../controllers/enquiry.controller.js';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { optionalAuth } from '../middleware/auth.js';
import { botCheck } from '../middleware/botCheck.js';
import { validateEnquiryInput } from '../middleware/validateInput.js';

const router = Router();

router.post('/', optionalAuth, botCheck, validateEnquiryInput, asyncHandler(submitEnquiry));

export default router;
