import crypto from 'node:crypto';
import dotenv from 'dotenv';

dotenv.config();

// Generate ephemeral runtime fallback secrets if env vars are unset so no hardcoded secret ever exists in source.
const ephemeralJwtSecret = crypto.randomBytes(32).toString('hex');
const ephemeralGatewaySecret = crypto.randomBytes(32).toString('hex');

export const env = {
  NODE_ENV: process.env.NODE_ENV || 'development',
  PORT: Number(process.env.PORT || 3000),
  APP_URL: process.env.APP_URL || 'http://localhost:3000',
  DB_PATH: process.env.DB_PATH || './data/propslice.db',
  JWT_SECRET: process.env.JWT_SECRET && process.env.JWT_SECRET.trim().length >= 16
    ? process.env.JWT_SECRET.trim()
    : ephemeralJwtSecret,
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '1d',
  RAZORPAY_KEY_ID: process.env.RAZORPAY_KEY_ID || 'rzp_test_propslice',
  RAZORPAY_KEY_SECRET: process.env.RAZORPAY_KEY_SECRET && process.env.RAZORPAY_KEY_SECRET.trim().length > 0
    ? process.env.RAZORPAY_KEY_SECRET.trim()
    : ephemeralGatewaySecret,
  PLATFORM_FEE_PCT: Number(process.env.PLATFORM_FEE_PCT || 2),
  BROKER_COMMISSION_PCT: Number(process.env.BROKER_COMMISSION_PCT || 1),
};
