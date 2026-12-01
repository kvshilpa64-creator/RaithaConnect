export type UserRole = 'farmer' | 'consumer' | 'admin';

export interface FarmerProfile {
  id: number;
  userId: number;
  village: string;
  district: string;
  farmLocation: string;
  bio: string;
  verified: boolean;
  isDemo: boolean;
}

export interface ConsumerProfile {
  id: number;
  userId: number;
  deliveryAddress: string;
  villageOrTown: string;
  district: string;
  pinCode: string;
  isDemo: boolean;
}

export interface AppUser {
  id: number;
  uid: string;
  email: string;
  role: UserRole;
  fullName: string;
  mobileNumber: string;
  isActive: boolean;
  farmerProfile: FarmerProfile | null;
  consumerProfile: ConsumerProfile | null;
  unreadNotifications: number;
}

export interface Category {
  id: number;
  name: string;
  nameKn: string;
  slug: string;
  description: string;
  sortOrder: number;
}

export interface Product {
  id: number;
  farmerId: number;
  categoryId: number;
  name: string;
  nameKn: string;
  unit: 'kg' | 'g' | 'piece' | 'bunch' | string;
  pricePerUnit: number;
  availableQty: number;
  harvestDate: string;
  description: string;
  farmLocation: string;
  district: string;
  imageUrl: string;
  isAvailable: boolean;
  isSeasonal: boolean;
  isDemo: boolean;
  createdAt: string;
  categoryName: string;
  categoryNameKn: string;
  farmerName: string;
  farmerMobile?: string;
  farmerVillage?: string | null;
  farmerBio?: string | null;
  farmerVerified?: boolean | null;
  avgRating?: number | null;
  reviewCount?: number;
}

export interface CartItem {
  itemId: number;
  productId: number;
  quantity: number;
  name: string;
  nameKn: string;
  unit: string;
  pricePerUnit: number;
  availableQty: number;
  isAvailable: boolean;
  imageUrl: string;
  farmLocation: string;
  district: string;
  farmerId: number;
  farmerName: string;
  lineTotal: number;
}

export interface CartFarmerGroup {
  farmerId: number;
  farmerName: string;
  district: string;
  items: CartItem[];
  subtotal: number;
  deliveryFee: number;
  total: number;
}

export interface CartData {
  cartId: number;
  items: CartItem[];
  farmerGroups: CartFarmerGroup[];
  itemCount: number;
  subtotal: number;
  deliveryFee: number;
  totalPayable: number;
}

export interface OrderItem {
  id?: number;
  productId: number | null;
  productName: string;
  unit: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
}

export interface ReviewItem {
  id: number;
  orderId: number;
  productId: number;
  consumerId: number;
  farmerId: number;
  rating: number;
  comment: string;
  createdAt: string;
  consumerName?: string;
}

export interface Order {
  id: number;
  orderCode: string;
  checkoutGroupId: string;
  consumerId: number;
  farmerId: number;
  status: string;
  rejectionReason: string;
  customerName: string;
  mobileNumber: string;
  deliveryAddress: string;
  villageOrTown: string;
  district: string;
  pinCode: string;
  preferredDeliveryDate: string;
  deliveryTimeSlot: string;
  instructions: string;
  paymentMethod: string;
  paymentStatus: string;
  subtotal: number;
  deliveryFee: number;
  totalAmount: number;
  createdAt: string;
  updatedAt: string;
  farmerName?: string;
  farmerMobile?: string;
  farmerVillage?: string | null;
  farmerDistrict?: string | null;
  items: OrderItem[];
  reviews?: ReviewItem[];
}

export interface MarketBenchmark {
  id: number;
  cropName: string;
  cropNameKn: string;
  mandiName: string;
  minPrice: number;
  modalPrice: number;
  maxPrice: number;
  unit: string;
  sourceNote: string;
  recordedDate: string;
}

export interface NotificationItem {
  id: number;
  userId: number;
  type: string;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export interface CropInsight {
  headline: string;
  pricingSuggestion: string;
  seasonalOpportunities: string[];
  bundlingTip: string;
}
