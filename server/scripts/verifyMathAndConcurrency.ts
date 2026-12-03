import assert from 'node:assert/strict';
import { seedDatabase } from './seedData.ts';
import { executeInvestment } from '../services/investment.service.ts';
import { calculatePayoutDistribution } from '../utils/money.ts';
import { db } from '../config/db.ts';

// 1. Verify PS12 Page 7 Exact Payout Example (₹1.4 Cr, 2% fee, Aman 20/1000 = ₹2,74,400, ROI 37.2%)
const example = calculatePayoutDistribution(1400000000, 2, 1000, [
  { investorId: 'aman', units: 20, investedAmount: 20000000 },
  { investorId: 'priya', units: 50, investedAmount: 50000000 },
  { investorId: 'karan', units: 400, investedAmount: 400000000 },
  { investorId: 'others', units: 530, investedAmount: 530000000 },
]);
assert.equal(example.platformFee, 28000000);
assert.equal(example.distributable, 1372000000);
assert.equal(example.items[0].amount, 27440000);
assert.equal(example.items[0].roiPct, 37.2);
assert.equal(example.items[1].amount, 68600000);
assert.equal(example.items[2].amount, 548800000);
assert.equal(
  example.items.reduce((s, i) => s + i.amount, 0),
  example.distributable
);
console.log('✓ Page 7 payout calculation & exact sum invariant verified');

// 2. Verify rounding remainder assignment on indivisible distributable amount
const oddDist = calculatePayoutDistribution(100001, 0, 3, [
  { investorId: 'small', units: 1, investedAmount: 33300 },
  { investorId: 'large', units: 2, investedAmount: 66600 },
]);
assert.equal(
  oddDist.items.reduce((s, i) => s + i.amount, 0),
  oddDist.distributable
);
console.log('✓ Rounding remainder assignment verified');

// 3. Verify negative ROI calculation when salePrice < valuation
const lossCase = calculatePayoutDistribution(800000000, 2, 1000, [
  { investorId: 'inv1', units: 1000, investedAmount: 1000000000 },
]);
assert.ok(lossCase.items[0].roiPct < 0, 'Loss sale must produce negative ROI');
console.log('✓ Negative ROI loss scenario verified');

// 4. Verify atomic over-funding prevention on Goa Villa (990/1000 sold -> 10 units remain)
seedDatabase(true);
const goaProp = db.prepare('SELECT unitsSold, totalUnits FROM properties WHERE id = ?').get('prop_goa_assagao') as {
  unitsSold: number;
  totalUnits: number;
};
assert.equal(goaProp.totalUnits - goaProp.unitsSold, 10);

const firstBuy = executeInvestment({ investorId: 'usr_inv_aman', propertyId: 'prop_goa_assagao', units: 10 });
assert.equal(firstBuy.property.status, 'FUNDED');

let conflictCaught = false;
try {
  executeInvestment({ investorId: 'usr_inv_sneha', propertyId: 'prop_goa_assagao', units: 10 });
} catch (err: any) {
  conflictCaught = err.statusCode === 409;
}
assert.ok(conflictCaught, 'Second buyer attempting to buy last 10 units must receive 409 conflict');
console.log('✓ Atomic over-funding prevention & auto-FUNDED verified');

// Restore clean seed state after test
seedDatabase(true);
console.log('✓ Seed state restored cleanly');
