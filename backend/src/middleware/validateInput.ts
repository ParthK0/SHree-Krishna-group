import { Request, Response, NextFunction } from 'express';
import {
  isIndianMobile,
  isValidEmail,
  isValidGSTIN,
  isValidVehicleNumber,
} from '../utils/validation.js';

export { isIndianMobile, isValidEmail };

export const validateBookingInput = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  const { name, phone, email, gstNumber, pickup, drop, weight } = req.body || {};
  const errors: Record<string, string> = {};

  if (!name || typeof name !== 'string' || name.trim().length < 2) {
    errors.name = 'Valid customer name is required (minimum 2 characters).';
  }

  if (!phone || !isIndianMobile(phone)) {
    errors.phone = 'Valid 10-digit Indian mobile number is required (starts with 6-9).';
  }

  if (email && !isValidEmail(String(email))) {
    errors.email = 'Please provide a valid email address.';
  }

  if (gstNumber && !isValidGSTIN(String(gstNumber))) {
    errors.gstNumber = 'Invalid 15-character GSTIN format.';
  }

  if (!pickup || typeof pickup !== 'string' || pickup.trim().length < 2) {
    errors.pickup = 'Valid pickup location is required.';
  }

  if (!drop || typeof drop !== 'string' || drop.trim().length < 2) {
    errors.drop = 'Valid drop location is required.';
  }

  if (weight !== undefined && weight !== null && weight !== '') {
    const str = String(weight).trim();
    if (str.length > 60) {
      errors.weight = 'Weight value is too long.';
    }
  }

  if (Object.keys(errors).length > 0) {
    res.status(422).json({
      success: false,
      message: 'Validation failed for booking submission.',
      errors,
    });
    return;
  }

  next();
};

export const validateEnquiryInput = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  const { name, phone, email, message } = req.body || {};
  const errors: Record<string, string> = {};

  if (!name || typeof name !== 'string' || name.trim().length < 2) {
    errors.name = 'Valid name is required (minimum 2 characters).';
  }

  if (!phone || !isIndianMobile(phone)) {
    errors.phone = 'Valid 10-digit Indian mobile number is required (starts with 6-9).';
  }

  if (email && !isValidEmail(String(email))) {
    errors.email = 'Please provide a valid email address.';
  }

  if (!message || typeof message !== 'string' || message.trim().length < 5) {
    errors.message = 'Message must be at least 5 characters long.';
  }

  if (Object.keys(errors).length > 0) {
    res.status(422).json({
      success: false,
      message: 'Validation failed for enquiry submission.',
      errors,
    });
    return;
  }

  next();
};

export const validateDriverInput = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  const { driverName, phone, vehicleNumber, vehicleType, emergencyContact } = req.body || {};
  const errors: Record<string, string> = {};

  if (!driverName || typeof driverName !== 'string' || driverName.trim().length < 2) {
    errors.driverName = 'Valid driver name is required.';
  }

  if (!phone || !isIndianMobile(phone)) {
    errors.phone = 'Valid 10-digit Indian mobile number is required (starts with 6-9).';
  }

  if (!vehicleNumber || !isValidVehicleNumber(String(vehicleNumber))) {
    errors.vehicleNumber = 'Valid vehicle registration number is required (e.g. RJ14GB1234).';
  }

  if (!vehicleType || typeof vehicleType !== 'string' || vehicleType.trim().length < 2) {
    errors.vehicleType = 'Vehicle type is required.';
  }

  if (emergencyContact && !isIndianMobile(String(emergencyContact))) {
    errors.emergencyContact = 'Emergency contact must be a valid 10-digit Indian mobile number.';
  }

  if (Object.keys(errors).length > 0) {
    res.status(422).json({
      success: false,
      message: 'Validation failed for driver registration.',
      errors,
    });
    return;
  }

  next();
};
