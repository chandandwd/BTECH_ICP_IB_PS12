import { z } from 'zod';

const strongPassword = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .regex(/[0-9]/, 'Password must include at least one number')
  .regex(/[^A-Za-z0-9]/, 'Password must include at least one special character');

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  email: z.string().trim().toLowerCase().email('Enter a valid email address'),
  phone: z.string().trim().min(10, 'Enter a valid 10-digit phone number').max(15),
  password: strongPassword,
  role: z.enum(['INVESTOR', 'BROKER']),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address'),
});

export const resetPasswordSchema = z.object({
  password: strongPassword,
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: strongPassword,
});

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(80),
  phone: z.string().trim().min(10).max(15),
});

const safeMediaUrl = z
  .string()
  .trim()
  .min(1)
  .refine(
    (u) => u.startsWith('/uploads/') || u.startsWith('/src/assets/') || u.startsWith('https://') || u.startsWith('http://'),
    'Media URL must be a valid upload path or http(s) URL'
  );

const mediaItemSchema = z.object({
  url: safeMediaUrl,
  publicId: z.string().trim().optional().default('local'),
  name: z.string().trim().optional().default('Asset'),
});

export const createPropertySchema = z
  .object({
    title: z.string().trim().min(5, 'Title must be at least 5 characters').max(140),
    description: z.string().trim().min(20, 'Description must be at least 20 characters').max(4000),
    type: z.enum(['APARTMENT', 'VILLA', 'COMMERCIAL', 'PLOT', 'WAREHOUSE']),
    address: z.string().trim().min(5).max(250),
    city: z.string().trim().min(2).max(80),
    state: z.string().trim().min(2).max(80),
    pincode: z.string().trim().min(4).max(12),
    geoLat: z.coerce.number().min(-90).max(90).default(28.4595),
    geoLng: z.coerce.number().min(-180).max(180).default(77.0266),
    areaSqft: z.coerce.number().int().positive('Area must be a positive integer'),
    images: z.array(mediaItemSchema).default([]),
    documents: z.array(mediaItemSchema).default([]),
    valuation: z.coerce.number().int().positive('Valuation in paise must be positive'),
    totalUnits: z.coerce.number().int().min(10, 'Total units must be at least 10').max(1000000),
    minUnits: z.coerce.number().int().min(1).default(1),
    maxUnitsPerInvestor: z.coerce.number().int().min(1).optional(),
    expectedAppreciationPct: z.coerce.number().min(0).max(100),
    rentalYieldPct: z.coerce.number().min(0).max(50),
    holdingPeriodMonths: z.coerce.number().int().min(3).max(240),
  })
  .superRefine((val, ctx) => {
    if (val.valuation % val.totalUnits !== 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['totalUnits'],
        message: 'Choose total units that divide valuation evenly',
      });
    } else if ((val.valuation / val.totalUnits) % 100 !== 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['totalUnits'],
        message: 'Unit price must be a whole rupee amount (no fractional paise)',
      });
    }
    if (val.minUnits > val.totalUnits) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['minUnits'],
        message: 'Minimum units cannot exceed total units',
      });
    }
  });

export const updatePropertySchema = z.object({
  title: z.string().trim().min(5).max(140).optional(),
  description: z.string().trim().min(20).max(4000).optional(),
  type: z.enum(['APARTMENT', 'VILLA', 'COMMERCIAL', 'PLOT', 'WAREHOUSE']).optional(),
  address: z.string().trim().min(5).max(250).optional(),
  city: z.string().trim().min(2).max(80).optional(),
  state: z.string().trim().min(2).max(80).optional(),
  pincode: z.string().trim().min(4).max(12).optional(),
  geoLat: z.coerce.number().min(-90).max(90).optional(),
  geoLng: z.coerce.number().min(-180).max(180).optional(),
  areaSqft: z.coerce.number().int().positive().optional(),
  images: z.array(mediaItemSchema).optional(),
  documents: z.array(mediaItemSchema).optional(),
  valuation: z.coerce.number().int().positive().optional(),
  totalUnits: z.coerce.number().int().min(10).max(1000000).optional(),
  minUnits: z.coerce.number().int().min(1).optional(),
  maxUnitsPerInvestor: z.coerce.number().int().min(1).optional(),
  expectedAppreciationPct: z.coerce.number().min(0).max(100).optional(),
  rentalYieldPct: z.coerce.number().min(0).max(50).optional(),
  holdingPeriodMonths: z.coerce.number().int().min(3).max(240).optional(),
});

export const rejectPropertySchema = z.object({
  reason: z.string().trim().min(5, 'Please provide a clear rejection reason').max(500),
});

export const statusTransitionSchema = z.object({
  status: z.enum(['HOLDING', 'CANCELLED']),
});

export const sellPropertySchema = z.object({
  salePrice: z.coerce.number().int().positive('Sale price in paise must be a positive integer'),
});

export const rentalDistributionSchema = z.object({
  totalRent: z.coerce.number().int().positive('Rental amount in paise must be a positive integer'),
  monthLabel: z.string().trim().min(3, 'Enter month label e.g. Dec 2026').max(40),
});

export const investSchema = z.object({
  propertyId: z.string().trim().min(1, 'Property ID is required'),
  units: z.coerce.number().int().positive('Units must be a positive whole number'),
  idempotencyKey: z.string().trim().max(100).optional(),
});

export const topupOrderSchema = z.object({
  amount: z.coerce
    .number()
    .int()
    .min(10000, 'Minimum top-up is ₹100')
    .max(1000000000, 'Maximum single top-up is ₹1 Cr'),
});

export const topupVerifySchema = z.object({
  razorpayOrderId: z.string().trim().min(1),
  razorpayPaymentId: z.string().trim().min(1),
  razorpaySignature: z.string().trim().min(1),
});

export const withdrawalRequestSchema = z.object({
  amount: z.coerce.number().int().min(10000, 'Minimum withdrawal is ₹100'),
  bankDetails: z.object({
    accountHolder: z.string().trim().min(2).max(80),
    accountNumberLast4: z.string().trim().regex(/^\d{4}$/, 'Enter last 4 digits of bank account'),
    ifsc: z.string().trim().min(4).max(15),
    bankName: z.string().trim().min(2).max(80),
  }),
});

export const withdrawalDecisionSchema = z.object({
  decision: z.enum(['APPROVED', 'REJECTED']),
  reason: z.string().trim().max(300).optional(),
});

export const kycSubmitSchema = z.object({
  idType: z.enum(['PAN_DEMO', 'AADHAAR_DEMO', 'PASSPORT_DEMO']),
  idLabel: z.string().trim().min(3).max(60),
  docs: z.array(mediaItemSchema).min(2, 'Upload both ID proof and selfie photo'),
});

export const kycDecisionSchema = z.object({
  decision: z.enum(['APPROVED', 'REJECTED']),
  reason: z.string().trim().max(300).optional(),
});

export const adminUserUpdateSchema = z.object({
  isActive: z.boolean().optional(),
  role: z.enum(['ADMIN', 'BROKER', 'INVESTOR']).optional(),
  brokerApproved: z.boolean().optional(),
});

export const settingsUpdateSchema = z.object({
  platformFeePct: z.coerce.number().min(0).max(20),
  brokerCommissionPct: z.coerce.number().min(0).max(20),
  maxOwnershipPct: z.coerce.number().min(1).max(100),
});

export const createEnquirySchema = z.object({
  propertyId: z.string().trim().min(1),
  message: z.string().trim().min(5, 'Enquiry message is too short').max(1500),
});

export const replyEnquirySchema = z.object({
  text: z.string().trim().min(2, 'Reply cannot be empty').max(1500),
});

export const createSecondaryListingSchema = z.object({
  propertyId: z.string().trim().min(1),
  units: z.coerce.number().int().positive(),
  pricePerUnit: z.coerce.number().int().positive(),
});
