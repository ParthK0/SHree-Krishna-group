import { Router } from 'express';
import { createBooking } from '../controllers/booking.controller.js';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { optionalAuth } from '../middleware/auth.js';
import { botCheck } from '../middleware/botCheck.js';
import { validateBookingInput } from '../middleware/validateInput.js';

const router = Router();

router.post('/', optionalAuth, botCheck, validateBookingInput, asyncHandler(createBooking));

export default router;
