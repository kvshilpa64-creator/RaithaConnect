import { relations } from 'drizzle-orm';
import {
  boolean,
  doublePrecision,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash'),
  role: text('role').notNull().default('consumer'), // 'farmer' | 'consumer' | 'admin'
  fullName: text('full_name').notNull().default(''),
  mobileNumber: text('mobile_number').notNull().default(''),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const farmerProfiles = pgTable('farmer_profiles', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  village: text('village').notNull(),
  district: text('district').notNull(),
  farmLocation: text('farm_location').notNull(),
  bio: text('bio').notNull().default(''),
  verified: boolean('verified').notNull().default(false),
  isDemo: boolean('is_demo').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const consumerProfiles = pgTable('consumer_profiles', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  deliveryAddress: text('delivery_address').notNull(),
  villageOrTown: text('village_or_town').notNull(),
  district: text('district').notNull(),
  pinCode: text('pin_code').notNull(),
  isDemo: boolean('is_demo').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const categories = pgTable('categories', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
  nameKn: text('name_kn').notNull().default(''),
  slug: text('slug').notNull().unique(),
  description: text('description').notNull().default(''),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const products = pgTable('products', {
  id: serial('id').primaryKey(),
  farmerId: integer('farmer_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  categoryId: integer('category_id')
    .references(() => categories.id, { onDelete: 'restrict' })
    .notNull(),
  name: text('name').notNull(),
  nameKn: text('name_kn').notNull().default(''),
  unit: text('unit').notNull().default('kg'), // 'kg' | 'g' | 'piece' | 'bunch'
  pricePerUnit: doublePrecision('price_per_unit').notNull(),
  availableQty: doublePrecision('available_qty').notNull(),
  harvestDate: text('harvest_date').notNull(), // YYYY-MM-DD
  description: text('description').notNull().default(''),
  farmLocation: text('farm_location').notNull(),
  district: text('district').notNull(),
  imageUrl: text('image_url').notNull().default(''),
  isAvailable: boolean('is_available').notNull().default(true),
  isSeasonal: boolean('is_seasonal').notNull().default(false),
  isDemo: boolean('is_demo').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const carts = pgTable('carts', {
  id: serial('id').primaryKey(),
  consumerId: integer('consumer_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const cartItems = pgTable(
  'cart_items',
  {
    id: serial('id').primaryKey(),
    cartId: integer('cart_id')
      .references(() => carts.id, { onDelete: 'cascade' })
      .notNull(),
    productId: integer('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    quantity: doublePrecision('quantity').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('cart_product_idx').on(table.cartId, table.productId)]
);

export const orders = pgTable('orders', {
  id: serial('id').primaryKey(),
  orderCode: text('order_code').notNull().unique(),
  checkoutGroupId: text('checkout_group_id').notNull(),
  consumerId: integer('consumer_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  farmerId: integer('farmer_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  status: text('status').notNull().default('Order Placed'),
  rejectionReason: text('rejection_reason').notNull().default(''),
  customerName: text('customer_name').notNull(),
  mobileNumber: text('mobile_number').notNull(),
  deliveryAddress: text('delivery_address').notNull(),
  villageOrTown: text('village_or_town').notNull(),
  district: text('district').notNull(),
  pinCode: text('pin_code').notNull(),
  preferredDeliveryDate: text('preferred_delivery_date').notNull(),
  deliveryTimeSlot: text('delivery_time_slot').notNull(),
  instructions: text('instructions').notNull().default(''),
  paymentMethod: text('payment_method').notNull().default('COD'),
  paymentStatus: text('payment_status').notNull().default('Pending COD'),
  subtotal: doublePrecision('subtotal').notNull(),
  deliveryFee: doublePrecision('delivery_fee').notNull().default(0),
  totalAmount: doublePrecision('total_amount').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const orderItems = pgTable('order_items', {
  id: serial('id').primaryKey(),
  orderId: integer('order_id')
    .references(() => orders.id, { onDelete: 'cascade' })
    .notNull(),
  productId: integer('product_id')
    .references(() => products.id, { onDelete: 'set null' }),
  productName: text('product_name').notNull(),
  unit: text('unit').notNull(),
  unitPrice: doublePrecision('unit_price').notNull(),
  quantity: doublePrecision('quantity').notNull(),
  lineTotal: doublePrecision('line_total').notNull(),
});

export const reviews = pgTable('reviews', {
  id: serial('id').primaryKey(),
  orderId: integer('order_id')
    .references(() => orders.id, { onDelete: 'cascade' })
    .notNull(),
  productId: integer('product_id')
    .references(() => products.id, { onDelete: 'cascade' })
    .notNull(),
  consumerId: integer('consumer_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  farmerId: integer('farmer_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  rating: integer('rating').notNull(),
  comment: text('comment').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const notifications = pgTable('notifications', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  type: text('type').notNull().default('info'),
  title: text('title').notNull(),
  message: text('message').notNull(),
  isRead: boolean('is_read').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const marketBenchmarks = pgTable('market_benchmarks', {
  id: serial('id').primaryKey(),
  cropName: text('crop_name').notNull(),
  cropNameKn: text('crop_name_kn').notNull().default(''),
  mandiName: text('mandi_name').notNull(),
  minPrice: doublePrecision('min_price').notNull(),
  modalPrice: doublePrecision('modal_price').notNull(),
  maxPrice: doublePrecision('max_price').notNull(),
  unit: text('unit').notNull().default('kg'),
  sourceNote: text('source_note').notNull(),
  recordedDate: text('recorded_date').notNull(),
});

export const appSettings = pgTable('app_settings', {
  id: serial('id').primaryKey(),
  key: text('key').notNull().unique(),
  value: text('value').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ one, many }) => ({
  farmerProfile: one(farmerProfiles, {
    fields: [users.id],
    references: [farmerProfiles.userId],
  }),
  consumerProfile: one(consumerProfiles, {
    fields: [users.id],
    references: [consumerProfiles.userId],
  }),
  products: many(products),
  cart: one(carts, {
    fields: [users.id],
    references: [carts.consumerId],
  }),
  notifications: many(notifications),
}));

export const farmerProfilesRelations = relations(farmerProfiles, ({ one }) => ({
  user: one(users, {
    fields: [farmerProfiles.userId],
    references: [users.id],
  }),
}));

export const consumerProfilesRelations = relations(consumerProfiles, ({ one }) => ({
  user: one(users, {
    fields: [consumerProfiles.userId],
    references: [users.id],
  }),
}));

export const categoriesRelations = relations(categories, ({ many }) => ({
  products: many(products),
}));

export const productsRelations = relations(products, ({ one, many }) => ({
  farmer: one(users, {
    fields: [products.farmerId],
    references: [users.id],
  }),
  category: one(categories, {
    fields: [products.categoryId],
    references: [categories.id],
  }),
  reviews: many(reviews),
}));

export const cartsRelations = relations(carts, ({ one, many }) => ({
  consumer: one(users, {
    fields: [carts.consumerId],
    references: [users.id],
  }),
  items: many(cartItems),
}));

export const cartItemsRelations = relations(cartItems, ({ one }) => ({
  cart: one(carts, {
    fields: [cartItems.cartId],
    references: [carts.id],
  }),
  product: one(products, {
    fields: [cartItems.productId],
    references: [products.id],
  }),
}));

export const ordersRelations = relations(orders, ({ one, many }) => ({
  consumer: one(users, {
    fields: [orders.consumerId],
    references: [users.id],
  }),
  farmer: one(users, {
    fields: [orders.farmerId],
    references: [users.id],
  }),
  items: many(orderItems),
  reviews: many(reviews),
}));

export const orderItemsRelations = relations(orderItems, ({ one }) => ({
  order: one(orders, {
    fields: [orderItems.orderId],
    references: [orders.id],
  }),
  product: one(products, {
    fields: [orderItems.productId],
    references: [products.id],
  }),
}));
