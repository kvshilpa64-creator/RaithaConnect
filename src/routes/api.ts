import crypto from 'node:crypto';
import express, { type Response } from 'express';
import { and, count, desc, eq, ilike, inArray, or, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  appSettings,
  cartItems,
  carts,
  categories,
  consumerProfiles,
  farmerProfiles,
  marketBenchmarks,
  notifications,
  orderItems,
  orders,
  products,
  reviews,
  users,
} from '../db/schema.ts';
import { ensureSeeded } from '../db/seed.ts';
import {
  hashPassword,
  signSessionToken,
  verifyPassword,
} from '../lib/auth-utils.ts';
import { generateCropSellingInsights } from '../lib/gemini.ts';
import {
  type AuthRequest,
  optionalAuth,
  requireAuth,
  requireRole,
} from '../middleware/auth.ts';

const router = express.Router();

const DELIVERY_FEE_PER_FARM = 25;
const FREE_DELIVERY_THRESHOLD = 250;

const ALLOWED_UNITS = new Set(['kg', 'g', 'piece', 'bunch']);
const ALLOWED_STATUS_TRANSITIONS: Record<string, string[]> = {
  'Order Placed': ['Order Confirmed', 'Rejected'],
  'Order Confirmed': ['Vegetables Being Prepared'],
  'Vegetables Being Prepared': ['Ready for Delivery'],
  'Ready for Delivery': ['Out for Delivery'],
  'Out for Delivery': ['Delivered'],
};

function sanitizeImageUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/src/assets/images/') && !trimmed.includes('..')) {
    return trimmed;
  }
  if (trimmed.startsWith('svg:')) {
    return trimmed.slice(0, 40);
  }
  if (
    /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed) &&
    trimmed.length <= 2_000_000
  ) {
    return trimmed;
  }
  return '';
}

function generateOrderCode(): string {
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  const yr = new Date().getFullYear();
  return `RC-${yr}-${rand}`;
}

async function getFullUserPayload(userId: number) {
  const userRows = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  const u = userRows[0];
  if (!u) return null;

  const [fpRows, cpRows, unreadRows] = await Promise.all([
    db.select().from(farmerProfiles).where(eq(farmerProfiles.userId, u.id)).limit(1),
    db.select().from(consumerProfiles).where(eq(consumerProfiles.userId, u.id)).limit(1),
    db
      .select({ value: count() })
      .from(notifications)
      .where(and(eq(notifications.userId, u.id), eq(notifications.isRead, false))),
  ]);

  return {
    id: u.id,
    uid: u.uid,
    email: u.email,
    role: u.role,
    fullName: u.fullName,
    mobileNumber: u.mobileNumber,
    isActive: u.isActive,
    farmerProfile: fpRows[0] ?? null,
    consumerProfile: cpRows[0] ?? null,
    unreadNotifications: unreadRows[0]?.value ?? 0,
  };
}

// ---------- AUTHENTICATION ROUTES ----------

router.post('/auth/register', async (req, res: Response) => {
  try {
    const {
      fullName,
      mobileNumber,
      email,
      password,
      role,
      village,
      district,
      farmLocation,
      bio,
      deliveryAddress,
      villageOrTown,
      pinCode,
    } = req.body ?? {};

    if (!fullName || typeof fullName !== 'string' || fullName.trim().length < 2) {
      return res.status(400).json({ error: 'Full name is required (at least 2 characters).' });
    }
    if (!mobileNumber || !/^\d{10}$/.test(String(mobileNumber).trim())) {
      return res.status(400).json({ error: 'Valid 10-digit mobile number is required.' });
    }
    if (!email || typeof email !== 'string' || !email.includes('@')) {
      return res.status(400).json({ error: 'Valid email address is required.' });
    }
    if (!password || typeof password !== 'string' || password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }
    if (role !== 'farmer' && role !== 'consumer') {
      return res.status(400).json({ error: 'Role must be farmer or consumer.' });
    }

    if (role === 'farmer') {
      if (!village || !district || !farmLocation) {
        return res.status(400).json({
          error: 'Village, district, and farm location are required for farmer registration.',
        });
      }
    } else {
      if (!deliveryAddress || !villageOrTown || !district || !/^\d{6}$/.test(String(pinCode || '').trim())) {
        return res.status(400).json({
          error: 'Delivery address, village/town, district, and 6-digit PIN code are required.',
        });
      }
    }

    const cleanEmail = email.trim().toLowerCase();
    const existing = await db.select().from(users).where(eq(users.email, cleanEmail)).limit(1);
    if (existing[0]) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const passwordHash = hashPassword(password);
    const uid = `local:${crypto.randomUUID()}`;

    const createdUser = await db.transaction(async (tx) => {
      const insertedUsers = await tx
        .insert(users)
        .values({
          uid,
          email: cleanEmail,
          passwordHash,
          role,
          fullName: fullName.trim(),
          mobileNumber: String(mobileNumber).trim(),
          isActive: true,
        })
        .returning();

      const u = insertedUsers[0]!;

      if (role === 'farmer') {
        await tx.insert(farmerProfiles).values({
          userId: u.id,
          village: String(village).trim(),
          district: String(district).trim(),
          farmLocation: String(farmLocation).trim(),
          bio: typeof bio === 'string' ? bio.trim() : '',
          verified: false,
          isDemo: false,
        });
      } else {
        await tx.insert(consumerProfiles).values({
          userId: u.id,
          deliveryAddress: String(deliveryAddress).trim(),
          villageOrTown: String(villageOrTown).trim(),
          district: String(district).trim(),
          pinCode: String(pinCode).trim(),
          isDemo: false,
        });
      }

      return u;
    });

    const token = signSessionToken({
      userId: createdUser.id,
      uid: createdUser.uid,
      email: createdUser.email,
      role: createdUser.role,
    });

    const userPayload = await getFullUserPayload(createdUser.id);
    return res.status(201).json({ token, user: userPayload });
  } catch (error) {
    console.error('Register error:', error);
    return res.status(500).json({ error: 'Registration failed. Please try again.' });
  }
});

router.post('/auth/login', async (req, res: Response) => {
  try {
    const { email, password } = req.body ?? {};
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const cleanEmail = String(email).trim().toLowerCase();
    const rows = await db.select().from(users).where(eq(users.email, cleanEmail)).limit(1);
    const u = rows[0];

    if (!u || !u.passwordHash || !verifyPassword(String(password), u.passwordHash)) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }
    if (!u.isActive) {
      return res.status(403).json({ error: 'This account has been deactivated by an administrator.' });
    }

    const token = signSessionToken({
      userId: u.id,
      uid: u.uid,
      email: u.email,
      role: u.role,
    });

    const userPayload = await getFullUserPayload(u.id);
    return res.json({ token, user: userPayload });
  } catch (error) {
    console.error('Login error:', error);
    return res.status(500).json({ error: 'Login failed. Please try again.' });
  }
});

router.get('/auth/me', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const payload = await getFullUserPayload(req.authUser!.id);
    return res.json({ user: payload });
  } catch (error) {
    console.error('Auth me error:', error);
    return res.status(500).json({ error: 'Failed to load user profile.' });
  }
});

router.post('/auth/complete-profile', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.authUser!.id;
    const currentRole = req.authUser!.role;
    const {
      role,
      fullName,
      mobileNumber,
      village,
      district,
      farmLocation,
      bio,
      deliveryAddress,
      villageOrTown,
      pinCode,
    } = req.body ?? {};

    if (!fullName || typeof fullName !== 'string' || fullName.trim().length < 2) {
      return res.status(400).json({ error: 'Full name is required.' });
    }
    if (!mobileNumber || !/^\d{10}$/.test(String(mobileNumber).trim())) {
      return res.status(400).json({ error: 'Valid 10-digit mobile number is required.' });
    }

    const targetRole =
      currentRole === 'admin'
        ? 'admin'
        : role === 'farmer'
          ? 'farmer'
          : 'consumer';

    await db.transaction(async (tx) => {
      await tx
        .update(users)
        .set({
          fullName: fullName.trim(),
          mobileNumber: String(mobileNumber).trim(),
          role: targetRole,
        })
        .where(eq(users.id, userId));

      if (targetRole === 'farmer') {
        if (!village || !district || !farmLocation) {
          throw new Error('VALIDATION:Village, district, and farm location are required.');
        }
        await tx
          .insert(farmerProfiles)
          .values({
            userId,
            village: String(village).trim(),
            district: String(district).trim(),
            farmLocation: String(farmLocation).trim(),
            bio: typeof bio === 'string' ? bio.trim() : '',
            verified: false,
            isDemo: false,
          })
          .onConflictDoUpdate({
            target: farmerProfiles.userId,
            set: {
              village: String(village).trim(),
              district: String(district).trim(),
              farmLocation: String(farmLocation).trim(),
              bio: typeof bio === 'string' ? bio.trim() : '',
            },
          });
      } else if (targetRole === 'consumer') {
        if (!deliveryAddress || !villageOrTown || !district || !/^\d{6}$/.test(String(pinCode || '').trim())) {
          throw new Error('VALIDATION:Delivery address, town, district, and 6-digit PIN code are required.');
        }
        await tx
          .insert(consumerProfiles)
          .values({
            userId,
            deliveryAddress: String(deliveryAddress).trim(),
            villageOrTown: String(villageOrTown).trim(),
            district: String(district).trim(),
            pinCode: String(pinCode).trim(),
            isDemo: false,
          })
          .onConflictDoUpdate({
            target: consumerProfiles.userId,
            set: {
              deliveryAddress: String(deliveryAddress).trim(),
              villageOrTown: String(villageOrTown).trim(),
              district: String(district).trim(),
              pinCode: String(pinCode).trim(),
            },
          });
      }
    });

    const userPayload = await getFullUserPayload(userId);
    return res.json({ user: userPayload });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : '';
    if (msg.startsWith('VALIDATION:')) {
      return res.status(400).json({ error: msg.slice('VALIDATION:'.length) });
    }
    console.error('Complete profile error:', error);
    return res.status(500).json({ error: 'Failed to save profile.' });
  }
});

router.get('/auth/admin-status', async (_req, res: Response) => {
  try {
    const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
    if (envPasscode) {
      return res.json({ configured: true, mode: 'env' });
    }
    const claimed = await db
      .select()
      .from(appSettings)
      .where(eq(appSettings.key, 'admin_passcode_hash'))
      .limit(1);
    return res.json({
      configured: Boolean(claimed[0]?.value),
      mode: claimed[0]?.value ? 'claimed' : 'unclaimed',
    });
  } catch (error) {
    console.error('Admin status error:', error);
    return res.status(500).json({ error: 'Failed to check admin configuration.' });
  }
});

router.post('/auth/admin-claim', async (req, res: Response) => {
  try {
    const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
    if (envPasscode) {
      return res.status(403).json({
        error: 'Admin passcode is managed via environment configuration.',
      });
    }

    const { passcode, email } = req.body ?? {};
    if (!passcode || typeof passcode !== 'string' || passcode.length < 8) {
      return res.status(400).json({
        error: 'Choose an administrator passcode of at least 8 characters.',
      });
    }

    const adminEmail =
      typeof email === 'string' && email.includes('@')
        ? email.trim().toLowerCase()
        : 'admin@raithaconnect.in';

    const passcodeHash = hashPassword(passcode);

    const adminUser = await db.transaction(async (tx) => {
      const insertedSetting = await tx
        .insert(appSettings)
        .values({
          key: 'admin_passcode_hash',
          value: passcodeHash,
        })
        .onConflictDoNothing()
        .returning();

      if (!insertedSetting[0]) {
        throw new Error('ALREADY_CLAIMED');
      }

      const upsertedAdmin = await tx
        .insert(users)
        .values({
          uid: `admin:${crypto.randomUUID()}`,
          email: adminEmail,
          passwordHash: passcodeHash,
          role: 'admin',
          fullName: 'RaithaConnect Administrator',
          mobileNumber: '9999999999',
          isActive: true,
        })
        .onConflictDoUpdate({
          target: users.email,
          set: { role: 'admin', isActive: true },
        })
        .returning();

      return upsertedAdmin[0]!;
    });

    const token = signSessionToken({
      userId: adminUser.id,
      uid: adminUser.uid,
      email: adminUser.email,
      role: 'admin',
    });
    const userPayload = await getFullUserPayload(adminUser.id);
    return res.status(201).json({ token, user: userPayload });
  } catch (error: unknown) {
    if (error instanceof Error && error.message === 'ALREADY_CLAIMED') {
      return res.status(409).json({
        error: 'Administrator access has already been claimed. Please sign in with your passcode.',
      });
    }
    console.error('Admin claim error:', error);
    return res.status(500).json({ error: 'Failed to claim administrator access.' });
  }
});

router.post('/auth/admin-login', async (req, res: Response) => {
  try {
    const { passcode } = req.body ?? {};
    if (!passcode || typeof passcode !== 'string') {
      return res.status(400).json({ error: 'Passcode is required.' });
    }

    const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
    let authorized = false;

    if (envPasscode) {
      const a = Buffer.from(passcode);
      const b = Buffer.from(envPasscode);
      authorized = a.length === b.length && crypto.timingSafeEqual(a, b);
    } else {
      const claimed = await db
        .select()
        .from(appSettings)
        .where(eq(appSettings.key, 'admin_passcode_hash'))
        .limit(1);
      if (!claimed[0]?.value) {
        return res.status(400).json({
          error: 'Administrator passcode not set yet. Complete initial admin setup first.',
        });
      }
      authorized = verifyPassword(passcode, claimed[0].value);
    }

    if (!authorized) {
      return res.status(401).json({ error: 'Invalid administrator passcode.' });
    }

    const adminRows = await db
      .select()
      .from(users)
      .where(eq(users.role, 'admin'))
      .limit(1);

    let adminUser = adminRows[0];
    if (!adminUser) {
      const inserted = await db
        .insert(users)
        .values({
          uid: `admin:${crypto.randomUUID()}`,
          email: 'admin@raithaconnect.in',
          role: 'admin',
          fullName: 'RaithaConnect Administrator',
          mobileNumber: '9999999999',
          isActive: true,
        })
        .returning();
      adminUser = inserted[0]!;
    }

    const token = signSessionToken({
      userId: adminUser.id,
      uid: adminUser.uid,
      email: adminUser.email,
      role: 'admin',
    });
    const userPayload = await getFullUserPayload(adminUser.id);
    return res.json({ token, user: userPayload });
  } catch (error) {
    console.error('Admin login error:', error);
    return res.status(500).json({ error: 'Admin sign in failed.' });
  }
});

// ---------- PUBLIC MARKETPLACE ROUTES ----------

router.get('/categories', async (_req, res: Response) => {
  try {
    await ensureSeeded();
    const rows = await db.select().from(categories).orderBy(categories.sortOrder, categories.name);
    return res.json({ categories: rows });
  } catch (error) {
    console.error('Categories error:', error);
    return res.status(500).json({ error: 'Failed to load categories.' });
  }
});

router.get('/benchmarks', async (_req, res: Response) => {
  try {
    await ensureSeeded();
    const rows = await db.select().from(marketBenchmarks).orderBy(marketBenchmarks.cropName);
    return res.json({ benchmarks: rows });
  } catch (error) {
    console.error('Benchmarks error:', error);
    return res.status(500).json({ error: 'Failed to load market benchmarks.' });
  }
});

router.get('/products', optionalAuth, async (req: AuthRequest, res: Response) => {
  try {
    await ensureSeeded();
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const categoryId = req.query.categoryId ? Number(req.query.categoryId) : null;
    const district = typeof req.query.district === 'string' ? req.query.district.trim() : '';
    const seasonal = req.query.seasonal === 'true';
    const sort = typeof req.query.sort === 'string' ? req.query.sort : 'newest';

    const conditions = [eq(products.isAvailable, true), sql`${products.availableQty} > 0`, eq(users.isActive, true)];
    if (categoryId && Number.isFinite(categoryId)) {
      conditions.push(eq(products.categoryId, categoryId));
    }
    if (district && district !== 'all') {
      conditions.push(eq(products.district, district));
    }
    if (seasonal) {
      conditions.push(eq(products.isSeasonal, true));
    }
    if (q) {
      const pattern = `%${q}%`;
      conditions.push(
        or(
          ilike(products.name, pattern),
          ilike(products.nameKn, pattern),
          ilike(products.district, pattern),
          ilike(products.farmLocation, pattern),
          ilike(users.fullName, pattern)
        )!
      );
    }

    const rows = await db
      .select({
        id: products.id,
        farmerId: products.farmerId,
        categoryId: products.categoryId,
        name: products.name,
        nameKn: products.nameKn,
        unit: products.unit,
        pricePerUnit: products.pricePerUnit,
        availableQty: products.availableQty,
        harvestDate: products.harvestDate,
        description: products.description,
        farmLocation: products.farmLocation,
        district: products.district,
        imageUrl: products.imageUrl,
        isAvailable: products.isAvailable,
        isSeasonal: products.isSeasonal,
        isDemo: products.isDemo,
        createdAt: products.createdAt,
        categoryName: categories.name,
        categoryNameKn: categories.nameKn,
        farmerName: users.fullName,
        farmerVillage: farmerProfiles.village,
        farmerVerified: farmerProfiles.verified,
      })
      .from(products)
      .innerJoin(users, eq(products.farmerId, users.id))
      .innerJoin(categories, eq(products.categoryId, categories.id))
      .leftJoin(farmerProfiles, eq(users.id, farmerProfiles.userId))
      .where(and(...conditions))
      .orderBy(
        sort === 'price_asc'
          ? products.pricePerUnit
          : sort === 'price_desc'
            ? desc(products.pricePerUnit)
            : desc(products.createdAt)
      );

    const reviewAggs = await db
      .select({
        productId: reviews.productId,
        avgRating: sql<number>`ROUND(AVG(${reviews.rating})::numeric, 1)::float`,
        reviewCount: count(),
      })
      .from(reviews)
      .groupBy(reviews.productId);

    const reviewMap = new Map(reviewAggs.map((r) => [r.productId, r]));

    const enriched = rows.map((row) => ({
      ...row,
      avgRating: reviewMap.get(row.id)?.avgRating ?? null,
      reviewCount: reviewMap.get(row.id)?.reviewCount ?? 0,
    }));

    return res.json({ products: enriched });
  } catch (error) {
    console.error('Products list error:', error);
    return res.status(500).json({ error: 'Failed to load products.' });
  }
});

router.get('/products/:id', async (req, res: Response) => {
  try {
    await ensureSeeded();
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) {
      return res.status(400).json({ error: 'Invalid product ID.' });
    }

    const rows = await db
      .select({
        id: products.id,
        farmerId: products.farmerId,
        categoryId: products.categoryId,
        name: products.name,
        nameKn: products.nameKn,
        unit: products.unit,
        pricePerUnit: products.pricePerUnit,
        availableQty: products.availableQty,
        harvestDate: products.harvestDate,
        description: products.description,
        farmLocation: products.farmLocation,
        district: products.district,
        imageUrl: products.imageUrl,
        isAvailable: products.isAvailable,
        isSeasonal: products.isSeasonal,
        isDemo: products.isDemo,
        createdAt: products.createdAt,
        categoryName: categories.name,
        categoryNameKn: categories.nameKn,
        farmerName: users.fullName,
        farmerMobile: users.mobileNumber,
        farmerVillage: farmerProfiles.village,
        farmerBio: farmerProfiles.bio,
        farmerVerified: farmerProfiles.verified,
      })
      .from(products)
      .innerJoin(users, eq(products.farmerId, users.id))
      .innerJoin(categories, eq(products.categoryId, categories.id))
      .leftJoin(farmerProfiles, eq(users.id, farmerProfiles.userId))
      .where(eq(products.id, id))
      .limit(1);

    const product = rows[0];
    if (!product) {
      return res.status(404).json({ error: 'Product not found.' });
    }

    const productReviews = await db
      .select({
        id: reviews.id,
        rating: reviews.rating,
        comment: reviews.comment,
        createdAt: reviews.createdAt,
        consumerName: users.fullName,
      })
      .from(reviews)
      .innerJoin(users, eq(reviews.consumerId, users.id))
      .where(eq(reviews.productId, id))
      .orderBy(desc(reviews.createdAt));

    // Find other farmers offering similar crop for price comparison
    const baseToken = product.name.split(' ').slice(-1)[0] || product.name;
    const comparable = await db
      .select({
        id: products.id,
        name: products.name,
        pricePerUnit: products.pricePerUnit,
        unit: products.unit,
        availableQty: products.availableQty,
        district: products.district,
        harvestDate: products.harvestDate,
        farmerName: users.fullName,
      })
      .from(products)
      .innerJoin(users, eq(products.farmerId, users.id))
      .where(
        and(
          eq(products.isAvailable, true),
          sql`${products.availableQty} > 0`,
          ilike(products.name, `%${baseToken}%`)
        )
      )
      .orderBy(products.pricePerUnit);

    return res.json({ product, reviews: productReviews, comparable });
  } catch (error) {
    console.error('Product detail error:', error);
    return res.status(500).json({ error: 'Failed to load product details.' });
  }
});

// ---------- FARMER DASHBOARD & MANAGEMENT ----------

router.get(
  '/farmer/dashboard',
  requireAuth,
  requireRole('farmer', 'admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const farmerId = req.authUser!.id;
      const [farmerProducts, farmerOrders, farmerNotifications] = await Promise.all([
        db
          .select({
            id: products.id,
            categoryId: products.categoryId,
            categoryName: categories.name,
            name: products.name,
            nameKn: products.nameKn,
            unit: products.unit,
            pricePerUnit: products.pricePerUnit,
            availableQty: products.availableQty,
            harvestDate: products.harvestDate,
            description: products.description,
            farmLocation: products.farmLocation,
            district: products.district,
            imageUrl: products.imageUrl,
            isAvailable: products.isAvailable,
            isSeasonal: products.isSeasonal,
            createdAt: products.createdAt,
          })
          .from(products)
          .innerJoin(categories, eq(products.categoryId, categories.id))
          .where(eq(products.farmerId, farmerId))
          .orderBy(desc(products.createdAt)),
        db
          .select()
          .from(orders)
          .where(eq(orders.farmerId, farmerId))
          .orderBy(desc(orders.createdAt)),
        db
          .select()
          .from(notifications)
          .where(eq(notifications.userId, farmerId))
          .orderBy(desc(notifications.createdAt))
          .limit(20),
      ]);

      const orderIds = farmerOrders.map((o) => o.id);
      const itemsByOrder = new Map<number, typeof orderItems.$inferSelect[]>();
      if (orderIds.length > 0) {
        const allItems = await db
          .select()
          .from(orderItems)
          .where(inArray(orderItems.orderId, orderIds));
        for (const item of allItems) {
          const list = itemsByOrder.get(item.orderId) ?? [];
          list.push(item);
          itemsByOrder.set(item.orderId, list);
        }
      }

      const pendingStatuses = new Set([
        'Order Placed',
        'Order Confirmed',
        'Vegetables Being Prepared',
        'Ready for Delivery',
        'Out for Delivery',
      ]);

      const totalStock = farmerProducts.reduce((sum, p) => sum + p.availableQty, 0);
      const pendingOrders = farmerOrders.filter((o) => pendingStatuses.has(o.status)).length;
      const completedOrders = farmerOrders.filter((o) => o.status === 'Delivered').length;
      const totalSales = farmerOrders
        .filter((o) => o.status !== 'Cancelled' && o.status !== 'Rejected')
        .reduce((sum, o) => sum + o.totalAmount, 0);

      const lowStockProducts = farmerProducts.filter((p) => p.availableQty <= 10);

      return res.json({
        stats: {
          totalProducts: farmerProducts.length,
          availableStock: Math.round(totalStock * 100) / 100,
          totalOrders: farmerOrders.length,
          pendingOrders,
          completedOrders,
          totalSales: Math.round(totalSales * 100) / 100,
        },
        products: farmerProducts,
        lowStockProducts,
        orders: farmerOrders.map((o) => ({
          ...o,
          items: itemsByOrder.get(o.id) ?? [],
        })),
        notifications: farmerNotifications,
      });
    } catch (error) {
      console.error('Farmer dashboard error:', error);
      return res.status(500).json({ error: 'Failed to load farmer dashboard.' });
    }
  }
);

router.post(
  '/farmer/products',
  requireAuth,
  requireRole('farmer', 'admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const farmerId = req.authUser!.id;
      const {
        name,
        nameKn,
        categoryId,
        unit,
        pricePerUnit,
        availableQty,
        harvestDate,
        description,
        farmLocation,
        district,
        imageUrl,
        isAvailable,
        isSeasonal,
      } = req.body ?? {};

      if (!name || typeof name !== 'string' || name.trim().length < 2) {
        return res.status(400).json({ error: 'Product name is required.' });
      }
      const catId = Number(categoryId);
      if (!Number.isFinite(catId)) {
        return res.status(400).json({ error: 'Valid category is required.' });
      }
      const cleanUnit = ALLOWED_UNITS.has(String(unit)) ? String(unit) : 'kg';
      const price = Number(pricePerUnit);
      const qty = Number(availableQty);
      if (!Number.isFinite(price) || price <= 0) {
        return res.status(400).json({ error: 'Price per unit must be greater than ₹0.' });
      }
      if (!Number.isFinite(qty) || qty < 0) {
        return res.status(400).json({ error: 'Available quantity must be 0 or greater.' });
      }
      if (!harvestDate || !farmLocation || !district) {
        return res.status(400).json({
          error: 'Harvest date, farm location, and district are required.',
        });
      }

      const inserted = await db
        .insert(products)
        .values({
          farmerId,
          categoryId: catId,
          name: name.trim(),
          nameKn: typeof nameKn === 'string' ? nameKn.trim() : '',
          unit: cleanUnit,
          pricePerUnit: Math.round(price * 100) / 100,
          availableQty: Math.round(qty * 100) / 100,
          harvestDate: String(harvestDate).trim(),
          description: typeof description === 'string' ? description.trim() : '',
          farmLocation: String(farmLocation).trim(),
          district: String(district).trim(),
          imageUrl: sanitizeImageUrl(imageUrl),
          isAvailable: isAvailable !== false && qty > 0,
          isSeasonal: Boolean(isSeasonal),
          isDemo: false,
        })
        .returning();

      return res.status(201).json({ product: inserted[0] });
    } catch (error) {
      console.error('Create product error:', error);
      return res.status(500).json({ error: 'Failed to create product.' });
    }
  }
);

router.put(
  '/farmer/products/:id',
  requireAuth,
  requireRole('farmer', 'admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isFinite(id)) {
        return res.status(400).json({ error: 'Invalid product ID.' });
      }

      const existing = await db.select().from(products).where(eq(products.id, id)).limit(1);
      const current = existing[0];
      if (!current) {
        return res.status(404).json({ error: 'Product not found.' });
      }
      if (current.farmerId !== req.authUser!.id && req.authUser!.role !== 'admin') {
        return res.status(403).json({ error: 'Forbidden: You can only edit your own products.' });
      }

      const {
        name,
        nameKn,
        categoryId,
        unit,
        pricePerUnit,
        availableQty,
        harvestDate,
        description,
        farmLocation,
        district,
        imageUrl,
        isAvailable,
        isSeasonal,
      } = req.body ?? {};

      const nextPrice = pricePerUnit !== undefined ? Number(pricePerUnit) : current.pricePerUnit;
      const nextQty = availableQty !== undefined ? Number(availableQty) : current.availableQty;
      if (!Number.isFinite(nextPrice) || nextPrice <= 0) {
        return res.status(400).json({ error: 'Price must be greater than ₹0.' });
      }
      if (!Number.isFinite(nextQty) || nextQty < 0) {
        return res.status(400).json({ error: 'Available quantity cannot be negative.' });
      }

      const updated = await db
        .update(products)
        .set({
          name: typeof name === 'string' && name.trim() ? name.trim() : current.name,
          nameKn: typeof nameKn === 'string' ? nameKn.trim() : current.nameKn,
          categoryId: categoryId !== undefined ? Number(categoryId) : current.categoryId,
          unit: unit && ALLOWED_UNITS.has(String(unit)) ? String(unit) : current.unit,
          pricePerUnit: Math.round(nextPrice * 100) / 100,
          availableQty: Math.round(nextQty * 100) / 100,
          harvestDate: typeof harvestDate === 'string' && harvestDate.trim() ? harvestDate.trim() : current.harvestDate,
          description: typeof description === 'string' ? description.trim() : current.description,
          farmLocation: typeof farmLocation === 'string' && farmLocation.trim() ? farmLocation.trim() : current.farmLocation,
          district: typeof district === 'string' && district.trim() ? district.trim() : current.district,
          imageUrl: imageUrl !== undefined ? sanitizeImageUrl(imageUrl) : current.imageUrl,
          isAvailable: isAvailable !== undefined ? Boolean(isAvailable) : current.isAvailable,
          isSeasonal: isSeasonal !== undefined ? Boolean(isSeasonal) : current.isSeasonal,
          updatedAt: new Date(),
        })
        .where(eq(products.id, id))
        .returning();

      return res.json({ product: updated[0] });
    } catch (error) {
      console.error('Update product error:', error);
      return res.status(500).json({ error: 'Failed to update product.' });
    }
  }
);

router.delete(
  '/farmer/products/:id',
  requireAuth,
  requireRole('farmer', 'admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isFinite(id)) {
        return res.status(400).json({ error: 'Invalid product ID.' });
      }
      const existing = await db.select().from(products).where(eq(products.id, id)).limit(1);
      const current = existing[0];
      if (!current) {
        return res.status(404).json({ error: 'Product not found.' });
      }
      if (current.farmerId !== req.authUser!.id && req.authUser!.role !== 'admin') {
        return res.status(403).json({ error: 'Forbidden: You can only delete your own products.' });
      }

      await db.delete(products).where(eq(products.id, id));
      return res.json({ success: true });
    } catch (error) {
      console.error('Delete product error:', error);
      return res.status(500).json({ error: 'Failed to delete product.' });
    }
  }
);

router.patch(
  '/farmer/orders/:id/status',
  requireAuth,
  requireRole('farmer', 'admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const id = Number(req.params.id);
      const { status, rejectionReason } = req.body ?? {};
      if (!Number.isFinite(id) || typeof status !== 'string') {
        return res.status(400).json({ error: 'Valid order ID and target status are required.' });
      }

      const updatedOrder = await db.transaction(async (tx) => {
        const rows = await tx.select().from(orders).where(eq(orders.id, id)).limit(1);
        const order = rows[0];
        if (!order) {
          throw new Error('NOT_FOUND');
        }
        if (order.farmerId !== req.authUser!.id && req.authUser!.role !== 'admin') {
          throw new Error('FORBIDDEN');
        }

        const allowedNext = ALLOWED_STATUS_TRANSITIONS[order.status] ?? [];
        if (!allowedNext.includes(status)) {
          throw new Error(`INVALID_TRANSITION:Cannot move from "${order.status}" to "${status}".`);
        }

        if (status === 'Rejected') {
          if (!rejectionReason || typeof rejectionReason !== 'string' || !rejectionReason.trim()) {
            throw new Error('VALIDATION:Please provide a rejection reason.');
          }
          // Restore reserved stock when rejected
          const items = await tx.select().from(orderItems).where(eq(orderItems.orderId, order.id));
          for (const item of items) {
            if (item.productId) {
              await tx
                .update(products)
                .set({
                  availableQty: sql`${products.availableQty} + ${item.quantity}`,
                  isAvailable: true,
                  updatedAt: new Date(),
                })
                .where(eq(products.id, item.productId));
            }
          }
        }

        const resRows = await tx
          .update(orders)
          .set({
            status,
            rejectionReason: status === 'Rejected' ? String(rejectionReason).trim() : order.rejectionReason,
            updatedAt: new Date(),
          })
          .where(eq(orders.id, id))
          .returning();

        await tx.insert(notifications).values({
          userId: order.consumerId,
          type: status === 'Rejected' ? 'warning' : 'order',
          title: `Order ${order.orderCode} Updated`,
          message:
            status === 'Rejected'
              ? `Order ${order.orderCode} was declined by farmer: ${String(rejectionReason).trim()}`
              : `Your order ${order.orderCode} is now: ${status}.`,
        });

        return resRows[0]!;
      });

      return res.json({ order: updatedOrder });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : '';
      if (msg === 'NOT_FOUND') return res.status(404).json({ error: 'Order not found.' });
      if (msg === 'FORBIDDEN') return res.status(403).json({ error: 'Forbidden.' });
      if (msg.startsWith('INVALID_TRANSITION:') || msg.startsWith('VALIDATION:')) {
        return res.status(400).json({ error: msg.split(':').slice(1).join(':') });
      }
      console.error('Update order status error:', error);
      return res.status(500).json({ error: 'Failed to update order status.' });
    }
  }
);

router.post('/ai/crop-insights', requireAuth, requireRole('farmer', 'admin'), async (req: AuthRequest, res: Response) => {
  try {
    const farmerId = req.authUser!.id;
    const language = req.body?.language === 'kn' ? 'kn' : 'en';

    const [fpRows, farmerProducts, farmerOrders] = await Promise.all([
      db.select().from(farmerProfiles).where(eq(farmerProfiles.userId, farmerId)).limit(1),
      db.select().from(products).where(eq(products.farmerId, farmerId)),
      db.select({ value: count() }).from(orders).where(eq(orders.farmerId, farmerId)),
    ]);

    const insights = await generateCropSellingInsights({
      farmerDistrict: fpRows[0]?.district || 'Karnataka',
      farmerVillage: fpRows[0]?.village || 'Local Farm',
      products: farmerProducts.map((p) => ({
        name: p.name,
        pricePerUnit: p.pricePerUnit,
        unit: p.unit,
        availableQty: p.availableQty,
      })),
      recentOrderCount: farmerOrders[0]?.value ?? 0,
      language,
    });

    return res.json({ insights });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to generate AI crop insights.';
    console.error('AI crop insights error:', error);
    return res.status(500).json({ error: message });
  }
});

// ---------- CART & CHECKOUT ROUTES ----------

async function buildCartResponse(consumerId: number) {
  let cartRows = await db.select().from(carts).where(eq(carts.consumerId, consumerId)).limit(1);
  if (!cartRows[0]) {
    cartRows = await db.insert(carts).values({ consumerId }).onConflictDoNothing().returning();
    if (!cartRows[0]) {
      cartRows = await db.select().from(carts).where(eq(carts.consumerId, consumerId)).limit(1);
    }
  }
  const cart = cartRows[0]!;

  const rows = await db
    .select({
      itemId: cartItems.id,
      productId: products.id,
      quantity: cartItems.quantity,
      name: products.name,
      nameKn: products.nameKn,
      unit: products.unit,
      pricePerUnit: products.pricePerUnit,
      availableQty: products.availableQty,
      isAvailable: products.isAvailable,
      imageUrl: products.imageUrl,
      farmLocation: products.farmLocation,
      district: products.district,
      farmerId: products.farmerId,
      farmerName: users.fullName,
    })
    .from(cartItems)
    .innerJoin(products, eq(cartItems.productId, products.id))
    .innerJoin(users, eq(products.farmerId, users.id))
    .where(eq(cartItems.cartId, cart.id))
    .orderBy(cartItems.createdAt);

  // Group by farmer
  const groupsMap = new Map<
    number,
    {
      farmerId: number;
      farmerName: string;
      district: string;
      items: Array<(typeof rows)[number] & { lineTotal: number }>;
      subtotal: number;
      deliveryFee: number;
      total: number;
    }
  >();

  for (const row of rows) {
    const lineTotal = Math.round(row.quantity * row.pricePerUnit * 100) / 100;
    const existing = groupsMap.get(row.farmerId);
    if (existing) {
      existing.items.push({ ...row, lineTotal });
      existing.subtotal = Math.round((existing.subtotal + lineTotal) * 100) / 100;
    } else {
      groupsMap.set(row.farmerId, {
        farmerId: row.farmerId,
        farmerName: row.farmerName,
        district: row.district,
        items: [{ ...row, lineTotal }],
        subtotal: lineTotal,
        deliveryFee: 0,
        total: 0,
      });
    }
  }

  const farmerGroups = Array.from(groupsMap.values()).map((g) => {
    const deliveryFee = g.subtotal >= FREE_DELIVERY_THRESHOLD ? 0 : DELIVERY_FEE_PER_FARM;
    return {
      ...g,
      deliveryFee,
      total: Math.round((g.subtotal + deliveryFee) * 100) / 100,
    };
  });

  const subtotal = Math.round(farmerGroups.reduce((s, g) => s + g.subtotal, 0) * 100) / 100;
  const deliveryFee = Math.round(farmerGroups.reduce((s, g) => s + g.deliveryFee, 0) * 100) / 100;
  const totalPayable = Math.round((subtotal + deliveryFee) * 100) / 100;

  return {
    cartId: cart.id,
    items: rows.map((r) => ({
      ...r,
      lineTotal: Math.round(r.quantity * r.pricePerUnit * 100) / 100,
    })),
    farmerGroups,
    itemCount: rows.length,
    subtotal,
    deliveryFee,
    totalPayable,
  };
}

router.get('/cart', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const cartData = await buildCartResponse(req.authUser!.id);
    return res.json(cartData);
  } catch (error) {
    console.error('Get cart error:', error);
    return res.status(500).json({ error: 'Failed to load shopping cart.' });
  }
});

router.post('/cart/items', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const consumerId = req.authUser!.id;
    const productId = Number(req.body?.productId);
    const quantity = Number(req.body?.quantity);

    if (!Number.isFinite(productId) || !Number.isFinite(quantity) || quantity <= 0) {
      return res.status(400).json({ error: 'Valid product and positive quantity are required.' });
    }

    const prodRows = await db.select().from(products).where(eq(products.id, productId)).limit(1);
    const prod = prodRows[0];
    if (!prod || !prod.isAvailable) {
      return res.status(404).json({ error: 'Product is not currently available.' });
    }
    if (prod.farmerId === consumerId) {
      return res.status(400).json({ error: 'You cannot add your own listed produce to your cart.' });
    }

    const cartData = await buildCartResponse(consumerId);
    const existingItem = cartData.items.find((i) => i.productId === productId);
    const targetQty = Math.round(((existingItem?.quantity ?? 0) + quantity) * 100) / 100;

    if (targetQty > prod.availableQty) {
      return res.status(400).json({
        error: `Only ${prod.availableQty} ${prod.unit} available in stock.`,
      });
    }

    await db
      .insert(cartItems)
      .values({
        cartId: cartData.cartId,
        productId,
        quantity: targetQty,
      })
      .onConflictDoUpdate({
        target: [cartItems.cartId, cartItems.productId],
        set: { quantity: targetQty },
      });

    const updated = await buildCartResponse(consumerId);
    return res.json(updated);
  } catch (error) {
    console.error('Add cart item error:', error);
    return res.status(500).json({ error: 'Failed to add item to cart.' });
  }
});

router.patch('/cart/items/:itemId', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const consumerId = req.authUser!.id;
    const itemId = Number(req.params.itemId);
    const quantity = Number(req.body?.quantity);
    if (!Number.isFinite(itemId) || !Number.isFinite(quantity)) {
      return res.status(400).json({ error: 'Valid item ID and quantity are required.' });
    }

    const cartRows = await db.select().from(carts).where(eq(carts.consumerId, consumerId)).limit(1);
    const cart = cartRows[0];
    if (!cart) {
      return res.status(404).json({ error: 'Cart not found.' });
    }

    const itemRows = await db
      .select()
      .from(cartItems)
      .where(and(eq(cartItems.id, itemId), eq(cartItems.cartId, cart.id)))
      .limit(1);
    const item = itemRows[0];
    if (!item) {
      return res.status(404).json({ error: 'Cart item not found.' });
    }

    if (quantity <= 0) {
      await db.delete(cartItems).where(eq(cartItems.id, itemId));
    } else {
      const prodRows = await db.select().from(products).where(eq(products.id, item.productId)).limit(1);
      const prod = prodRows[0];
      if (!prod || quantity > prod.availableQty) {
        return res.status(400).json({
          error: `Only ${prod?.availableQty ?? 0} ${prod?.unit ?? 'units'} available in stock.`,
        });
      }
      await db
        .update(cartItems)
        .set({ quantity: Math.round(quantity * 100) / 100 })
        .where(eq(cartItems.id, itemId));
    }

    const updated = await buildCartResponse(consumerId);
    return res.json(updated);
  } catch (error) {
    console.error('Update cart item error:', error);
    return res.status(500).json({ error: 'Failed to update cart.' });
  }
});

router.delete('/cart/items/:itemId', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const consumerId = req.authUser!.id;
    const itemId = Number(req.params.itemId);
    const cartRows = await db.select().from(carts).where(eq(carts.consumerId, consumerId)).limit(1);
    if (cartRows[0]) {
      await db
        .delete(cartItems)
        .where(and(eq(cartItems.id, itemId), eq(cartItems.cartId, cartRows[0].id)));
    }
    const updated = await buildCartResponse(consumerId);
    return res.json(updated);
  } catch (error) {
    console.error('Delete cart item error:', error);
    return res.status(500).json({ error: 'Failed to remove item.' });
  }
});

router.post('/orders/checkout', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const consumerId = req.authUser!.id;
    const {
      customerName,
      mobileNumber,
      deliveryAddress,
      villageOrTown,
      district,
      pinCode,
      preferredDeliveryDate,
      deliveryTimeSlot,
      instructions,
      paymentMethod,
    } = req.body ?? {};

    if (!customerName || typeof customerName !== 'string' || customerName.trim().length < 2) {
      return res.status(400).json({ error: 'Customer name is required.' });
    }
    if (!mobileNumber || !/^\d{10}$/.test(String(mobileNumber).trim())) {
      return res.status(400).json({ error: 'Valid 10-digit mobile number is required.' });
    }
    if (!deliveryAddress || !villageOrTown || !district) {
      return res.status(400).json({ error: 'Full delivery address, village/town, and district are required.' });
    }
    if (!pinCode || !/^\d{6}$/.test(String(pinCode).trim())) {
      return res.status(400).json({ error: 'Valid 6-digit PIN code is required.' });
    }
    if (!preferredDeliveryDate || !deliveryTimeSlot) {
      return res.status(400).json({ error: 'Preferred delivery date and time slot are required.' });
    }

    if (paymentMethod !== 'COD') {
      return res.status(400).json({
        error:
          'Online payment gateway and UPI merchant integration are not configured in this environment. Please select Cash on Delivery to place your order.',
      });
    }

    const createdOrders = await db.transaction(async (tx) => {
      const cartRows = await tx.select().from(carts).where(eq(carts.consumerId, consumerId)).limit(1);
      const cart = cartRows[0];
      if (!cart) {
        throw new Error('EMPTY_CART');
      }

      const items = await tx
        .select({
          cartItemId: cartItems.id,
          productId: products.id,
          quantity: cartItems.quantity,
          name: products.name,
          unit: products.unit,
          pricePerUnit: products.pricePerUnit,
          farmerId: products.farmerId,
        })
        .from(cartItems)
        .innerJoin(products, eq(cartItems.productId, products.id))
        .where(eq(cartItems.cartId, cart.id));

      if (items.length === 0) {
        throw new Error('EMPTY_CART');
      }

      // Group items by farmer
      const byFarmer = new Map<number, typeof items>();
      for (const item of items) {
        const list = byFarmer.get(item.farmerId) ?? [];
        list.push(item);
        byFarmer.set(item.farmerId, list);
      }

      const checkoutGroupId = `GRP-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
      const ordersOut = [];

      for (const [farmerId, fItems] of byFarmer.entries()) {
        let subtotal = 0;
        const preparedLines: Array<{
          productId: number;
          productName: string;
          unit: string;
          unitPrice: number;
          quantity: number;
          lineTotal: number;
        }> = [];

        for (const line of fItems) {
          // Atomic conditional decrement to prevent overselling
          const decResult = await tx
            .update(products)
            .set({
              availableQty: sql`ROUND((${products.availableQty} - ${line.quantity})::numeric, 2)::float`,
              isAvailable: sql`(${products.availableQty} - ${line.quantity}) > 0`,
              updatedAt: new Date(),
            })
            .where(
              and(
                eq(products.id, line.productId),
                eq(products.isAvailable, true),
                sql`${products.availableQty} >= ${line.quantity}`
              )
            )
            .returning();

          const updatedProduct = decResult[0];
          if (!updatedProduct) {
            throw new Error(`INSUFFICIENT_STOCK:${line.name}`);
          }

          if (updatedProduct.availableQty <= 10) {
            await tx.insert(notifications).values({
              userId: farmerId,
              type: 'low_stock',
              title: `Low Stock Alert: ${updatedProduct.name}`,
              message: `${updatedProduct.name} now has only ${updatedProduct.availableQty} ${updatedProduct.unit} left after an incoming order.`,
            });
          }

          const lineTotal = Math.round(line.quantity * line.pricePerUnit * 100) / 100;
          subtotal = Math.round((subtotal + lineTotal) * 100) / 100;

          preparedLines.push({
            productId: line.productId,
            productName: line.name,
            unit: line.unit,
            unitPrice: line.pricePerUnit,
            quantity: line.quantity,
            lineTotal,
          });
        }

        const deliveryFee = subtotal >= FREE_DELIVERY_THRESHOLD ? 0 : DELIVERY_FEE_PER_FARM;
        const totalAmount = Math.round((subtotal + deliveryFee) * 100) / 100;
        const orderCode = generateOrderCode();

        const insertedOrder = await tx
          .insert(orders)
          .values({
            orderCode,
            checkoutGroupId,
            consumerId,
            farmerId,
            status: 'Order Placed',
            customerName: customerName.trim(),
            mobileNumber: String(mobileNumber).trim(),
            deliveryAddress: String(deliveryAddress).trim(),
            villageOrTown: String(villageOrTown).trim(),
            district: String(district).trim(),
            pinCode: String(pinCode).trim(),
            preferredDeliveryDate: String(preferredDeliveryDate).trim(),
            deliveryTimeSlot: String(deliveryTimeSlot).trim(),
            instructions: typeof instructions === 'string' ? instructions.trim() : '',
            paymentMethod: 'COD',
            paymentStatus: 'Pending COD',
            subtotal,
            deliveryFee,
            totalAmount,
          })
          .returning();

        const orderRow = insertedOrder[0]!;

        await tx.insert(orderItems).values(
          preparedLines.map((l) => ({
            orderId: orderRow.id,
            ...l,
          }))
        );

        await tx.insert(notifications).values({
          userId: farmerId,
          type: 'order',
          title: `New Order ${orderCode}`,
          message: `${customerName.trim()} placed an order worth ₹${totalAmount} (${preparedLines.length} item${preparedLines.length > 1 ? 's' : ''}).`,
        });

        ordersOut.push({
          ...orderRow,
          items: preparedLines,
        });
      }

      await tx.delete(cartItems).where(eq(cartItems.cartId, cart.id));

      return { checkoutGroupId, orders: ordersOut };
    });

    return res.status(201).json(createdOrders);
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : '';
    if (msg === 'EMPTY_CART') {
      return res.status(400).json({ error: 'Your shopping cart is empty.' });
    }
    if (msg.startsWith('INSUFFICIENT_STOCK:')) {
      return res.status(409).json({
        error: `Insufficient stock for ${msg.slice('INSUFFICIENT_STOCK:'.length)}. Please adjust your cart quantity.`,
      });
    }
    console.error('Checkout error:', error);
    return res.status(500).json({ error: 'Failed to place order. Please try again.' });
  }
});

// ---------- CONSUMER ORDER TRACKING & REVIEWS ----------

router.get('/orders/my', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const consumerId = req.authUser!.id;
    const myOrders = await db
      .select({
        id: orders.id,
        orderCode: orders.orderCode,
        checkoutGroupId: orders.checkoutGroupId,
        consumerId: orders.consumerId,
        farmerId: orders.farmerId,
        status: orders.status,
        rejectionReason: orders.rejectionReason,
        customerName: orders.customerName,
        mobileNumber: orders.mobileNumber,
        deliveryAddress: orders.deliveryAddress,
        villageOrTown: orders.villageOrTown,
        district: orders.district,
        pinCode: orders.pinCode,
        preferredDeliveryDate: orders.preferredDeliveryDate,
        deliveryTimeSlot: orders.deliveryTimeSlot,
        instructions: orders.instructions,
        paymentMethod: orders.paymentMethod,
        paymentStatus: orders.paymentStatus,
        subtotal: orders.subtotal,
        deliveryFee: orders.deliveryFee,
        totalAmount: orders.totalAmount,
        createdAt: orders.createdAt,
        updatedAt: orders.updatedAt,
        farmerName: users.fullName,
        farmerMobile: users.mobileNumber,
        farmerVillage: farmerProfiles.village,
        farmerDistrict: farmerProfiles.district,
      })
      .from(orders)
      .innerJoin(users, eq(orders.farmerId, users.id))
      .leftJoin(farmerProfiles, eq(users.id, farmerProfiles.userId))
      .where(eq(orders.consumerId, consumerId))
      .orderBy(desc(orders.createdAt));

    const orderIds = myOrders.map((o) => o.id);
    const itemsMap = new Map<number, typeof orderItems.$inferSelect[]>();
    const reviewsMap = new Map<number, typeof reviews.$inferSelect[]>();

    if (orderIds.length > 0) {
      const [allItems, allReviews] = await Promise.all([
        db.select().from(orderItems).where(inArray(orderItems.orderId, orderIds)),
        db.select().from(reviews).where(inArray(reviews.orderId, orderIds)),
      ]);
      for (const it of allItems) {
        const list = itemsMap.get(it.orderId) ?? [];
        list.push(it);
        itemsMap.set(it.orderId, list);
      }
      for (const rv of allReviews) {
        const list = reviewsMap.get(rv.orderId) ?? [];
        list.push(rv);
        reviewsMap.set(rv.orderId, list);
      }
    }

    return res.json({
      orders: myOrders.map((o) => ({
        ...o,
        items: itemsMap.get(o.id) ?? [],
        reviews: reviewsMap.get(o.id) ?? [],
      })),
    });
  } catch (error) {
    console.error('My orders error:', error);
    return res.status(500).json({ error: 'Failed to load your orders.' });
  }
});

router.post('/orders/:id/cancel', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const id = Number(req.params.id);
    const consumerId = req.authUser!.id;
    if (!Number.isFinite(id)) {
      return res.status(400).json({ error: 'Invalid order ID.' });
    }

    const updated = await db.transaction(async (tx) => {
      const rows = await tx.select().from(orders).where(eq(orders.id, id)).limit(1);
      const order = rows[0];
      if (!order) throw new Error('NOT_FOUND');
      if (order.consumerId !== consumerId) throw new Error('FORBIDDEN');
      if (order.status !== 'Order Placed') {
        throw new Error('NOT_ELIGIBLE');
      }

      const items = await tx.select().from(orderItems).where(eq(orderItems.orderId, order.id));
      for (const item of items) {
        if (item.productId) {
          await tx
            .update(products)
            .set({
              availableQty: sql`${products.availableQty} + ${item.quantity}`,
              isAvailable: true,
              updatedAt: new Date(),
            })
            .where(eq(products.id, item.productId));
        }
      }

      const resRows = await tx
        .update(orders)
        .set({ status: 'Cancelled', updatedAt: new Date() })
        .where(eq(orders.id, id))
        .returning();

      await tx.insert(notifications).values({
        userId: order.farmerId,
        type: 'warning',
        title: `Order ${order.orderCode} Cancelled`,
        message: `Customer cancelled order ${order.orderCode}. Stock has been automatically restored.`,
      });

      return resRows[0]!;
    });

    return res.json({ order: updated });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : '';
    if (msg === 'NOT_FOUND') return res.status(404).json({ error: 'Order not found.' });
    if (msg === 'FORBIDDEN') return res.status(403).json({ error: 'Forbidden.' });
    if (msg === 'NOT_ELIGIBLE') {
      return res.status(400).json({
        error: 'Only orders in "Order Placed" stage can be cancelled.',
      });
    }
    console.error('Cancel order error:', error);
    return res.status(500).json({ error: 'Failed to cancel order.' });
  }
});

router.post('/orders/:id/reorder', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const id = Number(req.params.id);
    const consumerId = req.authUser!.id;
    const rows = await db.select().from(orders).where(eq(orders.id, id)).limit(1);
    const order = rows[0];
    if (!order || order.consumerId !== consumerId) {
      return res.status(404).json({ error: 'Order not found.' });
    }

    const items = await db.select().from(orderItems).where(eq(orderItems.orderId, order.id));
    const cartData = await buildCartResponse(consumerId);
    let addedCount = 0;

    for (const item of items) {
      if (!item.productId) continue;
      const prodRows = await db.select().from(products).where(eq(products.id, item.productId)).limit(1);
      const prod = prodRows[0];
      if (!prod || !prod.isAvailable || prod.availableQty <= 0) continue;

      const qtyToAdd = Math.min(item.quantity, prod.availableQty);
      if (qtyToAdd <= 0) continue;

      await db
        .insert(cartItems)
        .values({
          cartId: cartData.cartId,
          productId: prod.id,
          quantity: qtyToAdd,
        })
        .onConflictDoUpdate({
          target: [cartItems.cartId, cartItems.productId],
          set: { quantity: qtyToAdd },
        });
      addedCount += 1;
    }

    const updatedCart = await buildCartResponse(consumerId);
    return res.json({ addedCount, cart: updatedCart });
  } catch (error) {
    console.error('Reorder error:', error);
    return res.status(500).json({ error: 'Failed to reorder items.' });
  }
});

router.post('/reviews', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const consumerId = req.authUser!.id;
    const orderId = Number(req.body?.orderId);
    const productId = Number(req.body?.productId);
    const rating = Number(req.body?.rating);
    const comment = typeof req.body?.comment === 'string' ? req.body.comment.trim() : '';

    if (!Number.isFinite(orderId) || !Number.isFinite(productId) || !Number.isFinite(rating) || rating < 1 || rating > 5) {
      return res.status(400).json({ error: 'Valid order, product, and rating (1-5) are required.' });
    }

    const orderRows = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
    const order = orderRows[0];
    if (!order || order.consumerId !== consumerId) {
      return res.status(404).json({ error: 'Order not found.' });
    }
    if (order.status !== 'Delivered') {
      return res.status(400).json({ error: 'You can submit a review after the order is delivered.' });
    }

    const existing = await db
      .select()
      .from(reviews)
      .where(and(eq(reviews.orderId, orderId), eq(reviews.productId, productId), eq(reviews.consumerId, consumerId)))
      .limit(1);
    if (existing[0]) {
      return res.status(409).json({ error: 'You have already reviewed this item for this order.' });
    }

    const inserted = await db
      .insert(reviews)
      .values({
        orderId,
        productId,
        consumerId,
        farmerId: order.farmerId,
        rating: Math.round(rating),
        comment,
      })
      .returning();

    return res.status(201).json({ review: inserted[0] });
  } catch (error) {
    console.error('Review error:', error);
    return res.status(500).json({ error: 'Failed to submit review.' });
  }
});

router.get('/notifications', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const rows = await db
      .select()
      .from(notifications)
      .where(eq(notifications.userId, req.authUser!.id))
      .orderBy(desc(notifications.createdAt))
      .limit(30);
    return res.json({ notifications: rows });
  } catch (error) {
    console.error('Notifications error:', error);
    return res.status(500).json({ error: 'Failed to fetch notifications.' });
  }
});

router.post('/notifications/read', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    await db
      .update(notifications)
      .set({ isRead: true })
      .where(eq(notifications.userId, req.authUser!.id));
    return res.json({ success: true });
  } catch (error) {
    console.error('Mark read error:', error);
    return res.status(500).json({ error: 'Failed to mark notifications read.' });
  }
});

// ---------- ADMIN CONSOLE ROUTES ----------

router.get(
  '/admin/overview',
  requireAuth,
  requireRole('admin'),
  async (_req: AuthRequest, res: Response) => {
    try {
      await ensureSeeded();
      const [allUsers, allFarmers, allConsumers, allProducts, allOrders, allCategories] = await Promise.all([
        db.select({
          id: users.id,
          email: users.email,
          role: users.role,
          fullName: users.fullName,
          mobileNumber: users.mobileNumber,
          isActive: users.isActive,
          createdAt: users.createdAt,
        }).from(users).orderBy(desc(users.createdAt)),
        db
          .select({
            userId: users.id,
            fullName: users.fullName,
            email: users.email,
            mobileNumber: users.mobileNumber,
            isActive: users.isActive,
            village: farmerProfiles.village,
            district: farmerProfiles.district,
            farmLocation: farmerProfiles.farmLocation,
            verified: farmerProfiles.verified,
            isDemo: farmerProfiles.isDemo,
          })
          .from(users)
          .innerJoin(farmerProfiles, eq(users.id, farmerProfiles.userId)),
        db
          .select({
            userId: users.id,
            fullName: users.fullName,
            email: users.email,
            mobileNumber: users.mobileNumber,
            isActive: users.isActive,
            villageOrTown: consumerProfiles.villageOrTown,
            district: consumerProfiles.district,
            pinCode: consumerProfiles.pinCode,
            isDemo: consumerProfiles.isDemo,
          })
          .from(users)
          .innerJoin(consumerProfiles, eq(users.id, consumerProfiles.userId)),
        db
          .select({
            id: products.id,
            name: products.name,
            unit: products.unit,
            pricePerUnit: products.pricePerUnit,
            availableQty: products.availableQty,
            district: products.district,
            isAvailable: products.isAvailable,
            isDemo: products.isDemo,
            farmerName: users.fullName,
            categoryName: categories.name,
          })
          .from(products)
          .innerJoin(users, eq(products.farmerId, users.id))
          .innerJoin(categories, eq(products.categoryId, categories.id))
          .orderBy(desc(products.createdAt)),
        db
          .select({
            id: orders.id,
            orderCode: orders.orderCode,
            status: orders.status,
            customerName: orders.customerName,
            district: orders.district,
            totalAmount: orders.totalAmount,
            paymentMethod: orders.paymentMethod,
            createdAt: orders.createdAt,
            farmerId: orders.farmerId,
          })
          .from(orders)
          .orderBy(desc(orders.createdAt)),
        db.select().from(categories).orderBy(categories.sortOrder, categories.name),
      ]);

      const completedOrders = allOrders.filter((o) => o.status === 'Delivered').length;
      const pendingOrders = allOrders.filter(
        (o) => !['Delivered', 'Cancelled', 'Rejected'].includes(o.status)
      ).length;
      const grossSales = allOrders
        .filter((o) => !['Cancelled', 'Rejected'].includes(o.status))
        .reduce((sum, o) => sum + o.totalAmount, 0);

      return res.json({
        stats: {
          totalFarmers: allFarmers.length,
          totalConsumers: allConsumers.length,
          totalUsers: allUsers.length,
          totalProducts: allProducts.length,
          totalOrders: allOrders.length,
          pendingOrders,
          completedOrders,
          grossSales: Math.round(grossSales * 100) / 100,
        },
        farmers: allFarmers,
        consumers: allConsumers,
        products: allProducts,
        orders: allOrders,
        categories: allCategories,
      });
    } catch (error) {
      console.error('Admin overview error:', error);
      return res.status(500).json({ error: 'Failed to load administrator overview.' });
    }
  }
);

router.patch(
  '/admin/farmers/:userId/verify',
  requireAuth,
  requireRole('admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const userId = Number(req.params.userId);
      const verified = Boolean(req.body?.verified);
      const updated = await db
        .update(farmerProfiles)
        .set({ verified })
        .where(eq(farmerProfiles.userId, userId))
        .returning();
      if (!updated[0]) return res.status(404).json({ error: 'Farmer profile not found.' });
      return res.json({ farmerProfile: updated[0] });
    } catch (error) {
      console.error('Admin verify farmer error:', error);
      return res.status(500).json({ error: 'Failed to update farmer verification.' });
    }
  }
);

router.patch(
  '/admin/users/:userId/status',
  requireAuth,
  requireRole('admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const userId = Number(req.params.userId);
      if (userId === req.authUser!.id) {
        return res.status(400).json({ error: 'Cannot deactivate your own administrator account.' });
      }
      const isActive = Boolean(req.body?.isActive);
      const updated = await db
        .update(users)
        .set({ isActive })
        .where(eq(users.id, userId))
        .returning();
      if (!updated[0]) return res.status(404).json({ error: 'User not found.' });
      return res.json({ user: updated[0] });
    } catch (error) {
      console.error('Admin toggle user error:', error);
      return res.status(500).json({ error: 'Failed to update user account status.' });
    }
  }
);

router.delete(
  '/admin/products/:id',
  requireAuth,
  requireRole('admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const id = Number(req.params.id);
      await db.delete(products).where(eq(products.id, id));
      return res.json({ success: true });
    } catch (error) {
      console.error('Admin delete product error:', error);
      return res.status(500).json({ error: 'Failed to remove listing.' });
    }
  }
);

router.post(
  '/admin/categories',
  requireAuth,
  requireRole('admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const { name, nameKn, description } = req.body ?? {};
      if (!name || typeof name !== 'string' || !name.trim()) {
        return res.status(400).json({ error: 'Category name is required.' });
      }
      const cleanName = name.trim();
      const slug = cleanName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');

      const inserted = await db
        .insert(categories)
        .values({
          name: cleanName,
          nameKn: typeof nameKn === 'string' ? nameKn.trim() : '',
          slug: slug || `cat-${Date.now()}`,
          description: typeof description === 'string' ? description.trim() : '',
        })
        .returning();
      return res.status(201).json({ category: inserted[0] });
    } catch (error) {
      console.error('Admin add category error:', error);
      return res.status(500).json({ error: 'Failed to add category (name may already exist).' });
    }
  }
);

router.delete(
  '/admin/categories/:id',
  requireAuth,
  requireRole('admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const id = Number(req.params.id);
      const linked = await db
        .select({ value: count() })
        .from(products)
        .where(eq(products.categoryId, id));
      if ((linked[0]?.value ?? 0) > 0) {
        return res.status(400).json({
          error: 'Cannot delete category while products are still assigned to it.',
        });
      }
      await db.delete(categories).where(eq(categories.id, id));
      return res.json({ success: true });
    } catch (error) {
      console.error('Admin delete category error:', error);
      return res.status(500).json({ error: 'Failed to delete category.' });
    }
  }
);

export default router;
