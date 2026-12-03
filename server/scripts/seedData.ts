import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { db, initSchema, runInTransaction } from '../config/db.ts';
import { executeInvestment } from '../services/investment.service.ts';
import { postLedgerEntry } from '../services/ledger.service.ts';
import { createNotification } from '../services/notification.service.ts';
import { executePayout } from '../services/payout.service.ts';
import { transitionPropertyStatus } from '../services/property.service.ts';

const IMG_NOIDA = '/src/assets/images/prop_noida_apartment_1796297200305.jpg';
const IMG_BLR = '/src/assets/images/prop_bengaluru_commercial_1796297201385.jpg';
const IMG_GOA = '/src/assets/images/prop_goa_villa_1796297202071.jpg';
const IMG_PUNE = '/src/assets/images/prop_pune_warehouse_1796297202205.jpg';
const IMG_GGN = '/src/assets/images/prop_gurugram_penthouse_1796297203462.jpg';
const IMG_HERO = '/src/assets/images/hero_modern_skyline_1796297200793.jpg';

function makeImages(primary: string, alt1: string, alt2: string) {
  return JSON.stringify([
    { url: primary, publicId: 'seed-1', name: 'Primary Facade View' },
    { url: alt1, publicId: 'seed-2', name: 'Courtyard & Approach' },
    { url: alt2, publicId: 'seed-3', name: 'Architectural Perspective' },
  ]);
}

function makeDocs(title: string) {
  return JSON.stringify([
    { url: '#doc-title-deed', publicId: 'doc-1', name: `${title} - Title Deed & RERA.pdf` },
    { url: '#doc-valuation-report', publicId: 'doc-2', name: `${title} - Valuation Report.pdf` },
  ]);
}

export function seedDatabase(forceReset = false): { seeded: boolean; message: string } {
  initSchema();

  if (!forceReset) {
    const existing = db.prepare('SELECT COUNT(*) AS cnt FROM users').get() as { cnt: number };
    if (existing.cnt > 0) {
      return { seeded: false, message: 'Database already populated' };
    }
  }

  runInTransaction(() => {
    if (forceReset) {
      db.exec(`
        DELETE FROM audit_logs;
        DELETE FROM notifications;
        DELETE FROM enquiries;
        DELETE FROM withdrawals;
        DELETE FROM secondary_listings;
        DELETE FROM rental_distributions;
        DELETE FROM payouts;
        DELETE FROM topup_orders;
        DELETE FROM transactions;
        DELETE FROM investments;
        DELETE FROM properties;
        DELETE FROM refresh_tokens;
        DELETE FROM users;
        DELETE FROM settings;
      `);
    }

    const now = new Date().toISOString();

    db.prepare(
      `INSERT OR REPLACE INTO settings (id, platformFeePct, brokerCommissionPct, maxOwnershipPct, updatedAt)
       VALUES (1, 2, 1, 49, ?)`
    ).run(now);

    const adminHash = bcrypt.hashSync('Admin@123', 10);
    const brokerHash = bcrypt.hashSync('Broker@123', 10);
    const investorHash = bcrypt.hashSync('Investor@123', 10);

    const adminId = 'usr_admin_01';
    const rohitId = 'usr_broker_rohit';
    const meeraId = 'usr_broker_meera';
    const amanId = 'usr_inv_aman';
    const priyaId = 'usr_inv_priya';
    const karanId = 'usr_inv_karan';
    const snehaId = 'usr_inv_sneha';
    const vikramId = 'usr_inv_vikram';
    const nehaId = 'usr_inv_neha';

    const insertUser = db.prepare(
      `INSERT INTO users (id, name, email, phone, passwordHash, role, isActive, brokerApproved, kycStatus, kycDocs, kycReason, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    insertUser.run(adminId, 'Arjun Mehta (Admin)', 'admin@demo.com', '9810000001', adminHash, 'ADMIN', 1, 1, 'APPROVED', '[]', null, now, now);
    insertUser.run(rohitId, 'Rohit Sharma', 'rohit@demo.com', '9810000002', brokerHash, 'BROKER', 1, 1, 'APPROVED', '[]', null, now, now);
    insertUser.run(meeraId, 'Meera Nair', 'meera@demo.com', '9810000003', brokerHash, 'BROKER', 1, 0, 'APPROVED', '[]', null, now, now);

    const kycApprovedDocs = JSON.stringify([
      { url: IMG_NOIDA, publicId: 'kyc-id', name: 'Demo_ID_Card_Verified.pdf' },
      { url: IMG_HERO, publicId: 'kyc-selfie', name: 'Demo_Selfie_Capture.jpg' },
    ]);

    insertUser.run(amanId, 'Aman Verma', 'aman@demo.com', '9820000001', investorHash, 'INVESTOR', 1, 0, 'APPROVED', kycApprovedDocs, null, now, now);
    insertUser.run(priyaId, 'Priya Iyer', 'priya@demo.com', '9820000002', investorHash, 'INVESTOR', 1, 0, 'APPROVED', kycApprovedDocs, null, now, now);
    insertUser.run(karanId, 'Karan Malhotra', 'karan@demo.com', '9820000003', investorHash, 'INVESTOR', 1, 0, 'APPROVED', kycApprovedDocs, null, now, now);
    insertUser.run(snehaId, 'Sneha Kulkarni', 'sneha@demo.com', '9820000004', investorHash, 'INVESTOR', 1, 0, 'APPROVED', kycApprovedDocs, null, now, now);
    insertUser.run(vikramId, 'Vikram Rao', 'vikram@demo.com', '9820000005', investorHash, 'INVESTOR', 1, 0, 'APPROVED', kycApprovedDocs, null, now, now);
    insertUser.run(nehaId, 'Neha Gupta', 'neha@demo.com', '9820000006', investorHash, 'INVESTOR', 1, 0, 'PENDING', kycApprovedDocs, null, now, now);

    // Top-up investor wallets via append-only ledger (amounts in paise)
    const topups = [
      { userId: amanId, amount: 550000000, gw: 'pay_seed_aman_01', note: 'Initial Razorpay test top-up' }, // ₹55,00,000
      { userId: priyaId, amount: 1500000000, gw: 'pay_seed_priya_01', note: 'Initial Razorpay test top-up' }, // ₹1.5 Cr
      { userId: karanId, amount: 2800000000, gw: 'pay_seed_karan_01', note: 'Initial Razorpay test top-up' }, // ₹2.8 Cr
      { userId: snehaId, amount: 1700000000, gw: 'pay_seed_sneha_01', note: 'Initial Razorpay test top-up' }, // ₹1.7 Cr
      { userId: vikramId, amount: 1300000000, gw: 'pay_seed_vikram_01', note: 'Initial Razorpay test top-up' }, // ₹1.3 Cr
      { userId: nehaId, amount: 30000000, gw: 'pay_seed_neha_01', note: 'Initial Razorpay test top-up' }, // ₹3,00,000
    ];

    for (const t of topups) {
      postLedgerEntry({
        userId: t.userId,
        type: 'TOPUP',
        direction: 'CREDIT',
        amount: t.amount,
        refType: 'TopupOrder',
        refId: t.gw,
        gatewayPaymentId: t.gw,
        note: t.note,
      });
    }

    const insertProp = db.prepare(
      `INSERT INTO properties (
        id, title, description, type, address, city, state, pincode, geoLat, geoLng,
        areaSqft, images, documents, valuation, totalUnits, unitPrice, minUnits, maxUnitsPerInvestor,
        unitsSold, expectedAppreciationPct, rentalYieldPct, holdingPeriodMonths, status, rejectionReason,
        brokerId, approvedBy, liveAt, createdAt, updatedAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    // 1. LIVE partly funded — exact PS12 Noida example (₹1 Cr, 1000 units of ₹10,000)
    const propNoidaId = 'prop_noida_150';
    insertProp.run(
      propNoidaId,
      '2BHK Residence, Sector 150',
      'Corner 2BHK residential apartment in low-density green corridor of Sector 150, Noida. Ready-to-lease unit with metro connectivity along Noida-Greater Noida Expressway and verified RERA title.',
      'APARTMENT',
      'Plot SC-02, Sector 150',
      'Noida',
      'Uttar Pradesh',
      '201310',
      28.4316,
      77.4932,
      1380,
      makeImages(IMG_NOIDA, IMG_HERO, IMG_GGN),
      makeDocs('Sector 150 Noida'),
      1000000000, // ₹1,00,00,000 (1 Cr)
      1000,
      1000000, // ₹10,000 per unit
      1,
      490,
      0,
      12.0,
      3.5,
      24,
      'LIVE',
      null,
      rohitId,
      adminId,
      now,
      now,
      now
    );

    // 2. LIVE partly funded — Bengaluru Commercial IT Park (₹2.5 Cr, 1000 units of ₹25,000)
    const propBlrId = 'prop_blr_whitefield';
    insertProp.run(
      propBlrId,
      'Orion Tech Floor, Whitefield',
      'Grade-A leased commercial office floor in Whitefield IT corridor leased to an enterprise SaaS tenant on a 5-year lock-in with 5% annual escalation.',
      'COMMERCIAL',
      'EPIP Zone Phase II, Whitefield',
      'Bengaluru',
      'Karnataka',
      '560066',
      12.9766,
      77.7212,
      4200,
      makeImages(IMG_BLR, IMG_HERO, IMG_GGN),
      makeDocs('Orion Tech Floor'),
      2500000000, // ₹2.5 Cr
      1000,
      2500000, // ₹25,000 per unit
      2,
      490,
      0,
      10.5,
      8.2,
      36,
      'LIVE',
      null,
      rohitId,
      adminId,
      now,
      now,
      now
    );

    // 3. LIVE partly funded (99% funded — only 10 units remaining for concurrency test!)
    const propGoaId = 'prop_goa_assagao';
    insertProp.run(
      propGoaId,
      'Casa Limestone Villa, Assagao',
      'Boutique 4-bedroom luxury holiday villa in Assagao, North Goa, managed by a hospitality operator with peak season occupancy yields and strong coastal capital appreciation.',
      'VILLA',
      'Bairo Alto, Assagao',
      'North Goa',
      'Goa',
      '403507',
      15.5964,
      73.7764,
      3450,
      makeImages(IMG_GOA, IMG_HERO, IMG_NOIDA),
      makeDocs('Casa Limestone Villa'),
      2000000000, // ₹2 Cr
      1000,
      2000000, // ₹20,000 per unit
      1,
      490,
      0,
      14.0,
      6.4,
      30,
      'LIVE',
      null,
      rohitId,
      adminId,
      now,
      now,
      now
    );

    // 4. FUNDED — Pune Chakan Logistics Warehouse (100% funded, awaiting Admin -> HOLDING)
    const propPuneId = 'prop_pune_chakan';
    insertProp.run(
      propPuneId,
      'Chakan Logistics Bay II',
      'Pre-leased Grade-A industrial warehousing facility in MIDC Chakan Phase II serving Tier-1 automotive supply chain tenants.',
      'WAREHOUSE',
      'MIDC Phase II, Chakan',
      'Pune',
      'Maharashtra',
      '410501',
      18.7606,
      73.8636,
      12500,
      makeImages(IMG_PUNE, IMG_BLR, IMG_HERO),
      makeDocs('Chakan Logistics Bay'),
      1500000000, // ₹1.5 Cr
      1000,
      1500000, // ₹15,000 per unit
      2,
      490,
      0,
      11.0,
      9.1,
      36,
      'LIVE',
      null,
      rohitId,
      adminId,
      now,
      now,
      now
    );

    // 5. HOLDING — Gurugram Sky Terrace Residence
    const propGgnId = 'prop_ggn_golfcourse';
    insertProp.run(
      propGgnId,
      'Golf Course Ext. Sky Suite',
      'Prime residential suite on Golf Course Extension Road with club access, leased to expatriate corporate executives.',
      'APARTMENT',
      'Sector 65, Golf Course Ext. Road',
      'Gurugram',
      'Haryana',
      '122018',
      28.4022,
      77.0689,
      2150,
      makeImages(IMG_GGN, IMG_HERO, IMG_NOIDA),
      makeDocs('Gurugram Sky Suite'),
      1200000000, // ₹1.2 Cr
      1000,
      1200000, // ₹12,000 per unit
      1,
      490,
      0,
      13.5,
      4.2,
      24,
      'LIVE',
      null,
      rohitId,
      adminId,
      now,
      now,
      now
    );

    // 6. SOLD — Hyderabad Financial District Suite
    const propHydId = 'prop_hyd_nanakramguda';
    insertProp.run(
      propHydId,
      'Nanakramguda Studio Loft',
      'Modern commercial studio suite in Hyderabad Financial District. Successfully funded, held for 18 months, and exited at 40% gross appreciation.',
      'COMMERCIAL',
      'Financial District, Nanakramguda',
      'Hyderabad',
      'Telangana',
      '500032',
      17.4165,
      78.3426,
      1650,
      makeImages(IMG_HERO, IMG_BLR, IMG_GGN),
      makeDocs('Nanakramguda Loft'),
      1000000000, // ₹1 Cr
      1000,
      1000000, // ₹10,000 per unit
      1,
      490,
      0,
      12.0,
      5.5,
      18,
      'LIVE',
      null,
      rohitId,
      adminId,
      now,
      now,
      now
    );

    // 7. PENDING_APPROVAL — Mumbai Bandra Kurla Boutique Retail
    const propMumId = 'prop_mum_bkc';
    insertProp.run(
      propMumId,
      'BKC High-Street Retail Unit',
      'Ground-floor boutique commercial retail storefront in Bandra Kurla Complex perimeter with steady corporate footfall.',
      'COMMERCIAL',
      'G Block, Bandra Kurla Complex',
      'Mumbai',
      'Maharashtra',
      '400051',
      19.0653,
      72.8682,
      950,
      makeImages(IMG_BLR, IMG_HERO, IMG_GGN),
      makeDocs('BKC Retail Unit'),
      3000000000, // ₹3 Cr
      1000,
      3000000, // ₹30,000 per unit
      1,
      490,
      0,
      11.5,
      7.0,
      36,
      'PENDING_APPROVAL',
      null,
      rohitId,
      null,
      null,
      now,
      now
    );

    // 8. REJECTED — Chennai OMR Plot
    const propCheId = 'prop_che_omr';
    insertProp.run(
      propCheId,
      'OMR Coastal Corner Plot',
      'DTCP-approved corner land parcel near Sholinganallur IT Park along Old Mahabalipuram Road.',
      'PLOT',
      'Sholinganallur, OMR',
      'Chennai',
      'Tamil Nadu',
      '600119',
      12.901,
      80.2279,
      2800,
      makeImages(IMG_GOA, IMG_NOIDA, IMG_HERO),
      makeDocs('OMR Plot'),
      800000000, // ₹80 Lakh
      800,
      1000000, // ₹10,000 per unit
      1,
      392,
      0,
      15.0,
      0.0,
      24,
      'REJECTED',
      'Encumbrance certificate uploaded is older than 6 months; please attach updated EC and resubmit.',
      rohitId,
      null,
      null,
      now,
      now
    );

    // 9. DRAFT — Kochi Waterfront Villa
    const propKocId = 'prop_koc_marine';
    insertProp.run(
      propKocId,
      'Marine Drive Backwater Suite',
      'Waterfront residential apartment overlooking Kochi backwaters with private marina access.',
      'APARTMENT',
      'Shanmugham Road, Marine Drive',
      'Kochi',
      'Kerala',
      '682031',
      9.9772,
      76.2762,
      1850,
      makeImages(IMG_NOIDA, IMG_GOA, IMG_HERO),
      makeDocs('Kochi Suite'),
      900000000, // ₹90 Lakh
      900,
      1000000,
      1,
      441,
      0,
      11.0,
      4.5,
      24,
      'DRAFT',
      null,
      rohitId,
      null,
      null,
      now,
      now
    );

    // Execute real investments on LIVE properties via investment service
    // Noida: 420 / 1000 units sold (42%)
    executeInvestment({ investorId: priyaId, propertyId: propNoidaId, units: 50, idempotencyKey: 'seed-noida-priya' });
    executeInvestment({ investorId: karanId, propertyId: propNoidaId, units: 370, idempotencyKey: 'seed-noida-karan' });

    // Bengaluru: 310 / 1000 units sold (31%)
    executeInvestment({ investorId: amanId, propertyId: propBlrId, units: 40, idempotencyKey: 'seed-blr-aman' });
    executeInvestment({ investorId: snehaId, propertyId: propBlrId, units: 270, idempotencyKey: 'seed-blr-sneha' });

    // Goa: 990 / 1000 units sold (99% — 10 units remaining for concurrency test)
    executeInvestment({ investorId: karanId, propertyId: propGoaId, units: 450, idempotencyKey: 'seed-goa-karan' });
    executeInvestment({ investorId: priyaId, propertyId: propGoaId, units: 300, idempotencyKey: 'seed-goa-priya' });
    executeInvestment({ investorId: vikramId, propertyId: propGoaId, units: 240, idempotencyKey: 'seed-goa-vikram' });

    // Pune: 1000 / 1000 units sold -> auto-FUNDED + broker commission credited
    executeInvestment({ investorId: karanId, propertyId: propPuneId, units: 450, idempotencyKey: 'seed-pune-karan' });
    executeInvestment({ investorId: snehaId, propertyId: propPuneId, units: 350, idempotencyKey: 'seed-pune-sneha' });
    executeInvestment({ investorId: vikramId, propertyId: propPuneId, units: 200, idempotencyKey: 'seed-pune-vikram' });

    // Gurugram: 1000 / 1000 -> FUNDED -> HOLDING
    executeInvestment({ investorId: amanId, propertyId: propGgnId, units: 150, idempotencyKey: 'seed-ggn-aman' });
    executeInvestment({ investorId: priyaId, propertyId: propGgnId, units: 300, idempotencyKey: 'seed-ggn-priya' });
    executeInvestment({ investorId: karanId, propertyId: propGgnId, units: 450, idempotencyKey: 'seed-ggn-karan' });
    executeInvestment({ investorId: snehaId, propertyId: propGgnId, units: 100, idempotencyKey: 'seed-ggn-sneha' });
    transitionPropertyStatus(propGgnId, 'HOLDING', adminId);

    // Hyderabad: 1000 / 1000 -> FUNDED -> HOLDING -> SOLD at ₹1.4 Cr
    executeInvestment({ investorId: amanId, propertyId: propHydId, units: 200, idempotencyKey: 'seed-hyd-aman' });
    executeInvestment({ investorId: priyaId, propertyId: propHydId, units: 300, idempotencyKey: 'seed-hyd-priya' });
    executeInvestment({ investorId: vikramId, propertyId: propHydId, units: 350, idempotencyKey: 'seed-hyd-vikram' });
    executeInvestment({ investorId: snehaId, propertyId: propHydId, units: 150, idempotencyKey: 'seed-hyd-sneha' });
    transitionPropertyStatus(propHydId, 'HOLDING', adminId);
    executePayout(propHydId, 1400000000, adminId);

    // Seed an open enquiry thread between Aman and Rohit
    db.prepare(
      `INSERT INTO enquiries (id, propertyId, investorId, brokerId, messages, status, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, 'REPLIED', ?, ?)`
    ).run(
      'enq_seed_01',
      propNoidaId,
      amanId,
      rohitId,
      JSON.stringify([
        {
          from: 'INVESTOR',
          senderName: 'Aman Verma',
          text: 'Is the Noida Sector 150 unit currently occupied or ready for immediate lease handover?',
          at: now,
        },
        {
          from: 'BROKER',
          senderName: 'Rohit Sharma',
          text: 'Possession is complete with OC received. A corporate tenant LOI is ready for the 3.5% projected rental yield.',
          at: now,
        },
      ]),
      now,
      now
    );

    // Seed a pending withdrawal request from Priya for Admin queue testing
    db.prepare(
      `INSERT INTO withdrawals (id, userId, amount, status, bankDetails, createdAt)
       VALUES (?, ?, ?, 'PENDING', ?, ?)`
    ).run(
      'wdr_seed_01',
      priyaId,
      5000000, // ₹50,000
      JSON.stringify({
        accountHolder: 'Priya Iyer',
        accountNumberLast4: '4821',
        ifsc: 'HDFC0000240',
        bankName: 'HDFC Bank',
      }),
      now
    );

    // Seed a secondary market listing on Gurugram HOLDING property (Priya offers 25 units at ₹13,200/unit)
    db.prepare(
      `INSERT INTO secondary_listings (id, sellerId, propertyId, units, pricePerUnit, status, createdAt)
       VALUES (?, ?, ?, ?, ?, 'OPEN', ?)`
    ).run('sec_seed_01', priyaId, propGgnId, 25, 1320000, now);

    // Welcome notification for Aman & Admin
    createNotification({
      userId: amanId,
      type: 'KYC_APPROVED',
      title: 'KYC verification approved',
      body: 'Your KYC documents have been verified. You can now invest in any LIVE property.',
      link: '/properties',
    });
    createNotification({
      userId: adminId,
      type: 'KYC_PENDING',
      title: 'New KYC & Broker approvals pending',
      body: '1 investor KYC (Neha Gupta) and 1 broker account (Meera Nair) await review.',
      link: '/admin/kyc',
    });
  });

  return { seeded: true, message: 'Seeded 9 properties, 9 users, investments, ledger & payout data.' };
}

