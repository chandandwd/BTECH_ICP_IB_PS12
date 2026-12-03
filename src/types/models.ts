export type PropertyType = 'APARTMENT' | 'VILLA' | 'COMMERCIAL' | 'PLOT' | 'WAREHOUSE';

export type PropertyStatus =
  | 'DRAFT'
  | 'PENDING_APPROVAL'
  | 'LIVE'
  | 'FUNDED'
  | 'HOLDING'
  | 'SOLD'
  | 'REJECTED'
  | 'CANCELLED';

export interface MediaAsset {
  url: string;
  publicId?: string;
  name?: string;
}

export interface PropertyItem {
  id: string;
  title: string;
  description: string;
  type: PropertyType;
  address: string;
  city: string;
  state: string;
  pincode: string;
  geo: { lat: number; lng: number };
  areaSqft: number;
  images: MediaAsset[];
  documents: MediaAsset[];
  valuation: number; // paise
  totalUnits: number;
  unitPrice: number; // paise
  minUnits: number;
  maxUnitsPerInvestor: number;
  unitsSold: number;
  remainingUnits: number;
  fundingPct: number;
  expectedAppreciationPct: number;
  rentalYieldPct: number;
  holdingPeriodMonths: number;
  status: PropertyStatus;
  rejectionReason: string | null;
  brokerId: string;
  brokerName: string | null;
  investorCount: number;
  enquiryCount?: number;
  salePrice: number | null;
  soldAt: string | null;
  fundedAt: string | null;
  liveAt: string | null;
  createdAt: string;
  updatedAt: string;
  myOwnedUnits?: number;
  payout?: {
    salePrice: number;
    platformFee: number;
    distributable: number;
    executedAt: string;
  } | null;
  rentals?: Array<{
    id: string;
    totalRent: number;
    monthLabel: string;
    executedAt: string;
  }>;
}

export interface PaginatedResponse<T> {
  items: T[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface HoldingSummary {
  propertyId: string;
  title: string;
  city: string;
  type: PropertyType;
  image: string;
  propertyStatus: PropertyStatus;
  units: number;
  totalUnits: number;
  ownershipPct: number;
  investedAmount: number;
  estimatedValue: number;
  payoutReceived: number;
  roiPct: number;
}

export interface PortfolioSummary {
  walletBalance: number;
  totalInvested: number;
  currentValue: number;
  totalPayouts: number;
  totalRentalIncome: number;
  overallRoiPct: number;
  holdingsCount: number;
  allocation: Array<{ name: string; value: number; ownershipPct: number }>;
  holdings: HoldingSummary[];
}

export interface LedgerTransaction {
  id: string;
  userId: string;
  userName?: string;
  userEmail?: string;
  type: string;
  direction: 'CREDIT' | 'DEBIT';
  amount: number;
  balanceAfter: number;
  refType: string;
  refId: string;
  gatewayPaymentId: string | null;
  note: string;
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  type: string;
  title: string;
  body: string;
  link: string;
  read: boolean;
  createdAt: string;
}
