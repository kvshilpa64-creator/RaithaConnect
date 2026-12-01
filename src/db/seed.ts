import { count, eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  categories,
  consumerProfiles,
  farmerProfiles,
  marketBenchmarks,
  products,
  users,
} from './schema.ts';

let seedPromise: Promise<void> | null = null;

export async function ensureSeeded(): Promise<void> {
  if (!seedPromise) {
    seedPromise = runSeed().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  return seedPromise;
}

async function runSeed(): Promise<void> {
  const existingCatCount = await db.select({ value: count() }).from(categories);
  if ((existingCatCount[0]?.value ?? 0) > 0) {
    return;
  }

  const categoryRows = await db
    .insert(categories)
    .values([
      {
        name: 'Fresh Vegetables',
        nameKn: 'ತಾಜಾ ತರಕಾರಿಗಳು',
        slug: 'fresh-vegetables',
        description: 'Daily harvested tomatoes, brinjal, okra, beans, cabbage, and chillies.',
        sortOrder: 1,
      },
      {
        name: 'Leafy Greens',
        nameKn: 'ಸೊಪ್ಪುಗಳು',
        slug: 'leafy-greens',
        description: 'Morning-cut spinach, coriander, and kitchen herbs.',
        sortOrder: 2,
      },
      {
        name: 'Root & Tubers',
        nameKn: 'ಬೇರು ಮತ್ತು ಗೆಡ್ಡೆಗಳು',
        slug: 'root-tubers',
        description: 'Farm-fresh onions, potatoes, and hill carrots.',
        sortOrder: 3,
      },
      {
        name: 'Grains & Millets',
        nameKn: 'ಧಾನ್ಯಗಳು ಮತ್ತು ಸಿರಿಧಾನ್ಯಗಳು',
        slug: 'grains-millets',
        description: 'Karnataka ragi, aged Sona Masoori rice, and golden maize.',
        sortOrder: 4,
      },
      {
        name: 'Coconut & Staples',
        nameKn: 'ತೆಂಗಿನಕಾಯಿ ಮತ್ತು ಇತರೆ',
        slug: 'coconut-staples',
        description: 'Tender & mature coconuts and farm-direct pantry staples.',
        sortOrder: 5,
      },
    ])
    .onConflictDoNothing()
    .returning();

  const allCats =
    categoryRows.length > 0 ? categoryRows : await db.select().from(categories);
  const catMap = new Map(allCats.map((c) => [c.slug, c.id]));

  const existingProdCount = await db.select({ value: count() }).from(products);
  if ((existingProdCount[0]?.value ?? 0) > 0) {
    return;
  }

  const demoFarmers = [
    {
      uid: 'demo-farmer-kolar-1',
      email: 'ramesh.kolar@demo.raithaconnect.in',
      fullName: 'Ramesh Gowda (Demo Farmer)',
      mobileNumber: '9845011201',
      village: 'Vemagal',
      district: 'Kolar',
      farmLocation: 'Survey 42, Vemagal Hobli, Kolar Taluk',
      bio: 'Third-generation vegetable grower specializing in Nati tomatoes and green chillies using drip irrigation.',
    },
    {
      uid: 'demo-farmer-mandya-2',
      email: 'lakshmi.mandya@demo.raithaconnect.in',
      fullName: 'Lakshmi Narayana (Demo Farmer)',
      mobileNumber: '9845011202',
      village: 'Maddur',
      district: 'Mandya',
      farmLocation: 'Cauvery Basin Plot 18, Maddur, Mandya',
      bio: 'Cultivates chemical-free ragi, Sona Masoori paddy, tender coconuts, and seasonal leafy greens.',
    },
    {
      uid: 'demo-farmer-belagavi-3',
      email: 'basavaraj.belagavi@demo.raithaconnect.in',
      fullName: 'Basavaraj Patil (Demo Farmer)',
      mobileNumber: '9845011203',
      village: 'Bailhongal',
      district: 'Belagavi',
      farmLocation: 'Malaprabha Road Farm, Bailhongal, Belagavi',
      bio: 'Red onion, potato, and sweet maize producer supplying fresh sacks directly from cold-cured farm sheds.',
    },
    {
      uid: 'demo-farmer-hassan-4',
      email: 'kavitha.hassan@demo.raithaconnect.in',
      fullName: 'Kavitha Hegde (Demo Farmer)',
      mobileNumber: '9845011204',
      village: 'Sakleshpur',
      district: 'Hassan',
      farmLocation: 'Hemavathi Valley Farm, Alur, Hassan',
      bio: 'Grows crisp mountain carrots, French beans, cabbage, and cauliflower with rain-fed soil care.',
    },
  ];

  const farmerIds: Record<string, number> = {};
  for (const f of demoFarmers) {
    const inserted = await db
      .insert(users)
      .values({
        uid: f.uid,
        email: f.email,
        passwordHash: null,
        role: 'farmer',
        fullName: f.fullName,
        mobileNumber: f.mobileNumber,
        isActive: true,
      })
      .onConflictDoNothing()
      .returning();

    let userId = inserted[0]?.id;
    if (!userId) {
      const existing = await db
        .select()
        .from(users)
        .where(eq(users.uid, f.uid))
        .limit(1);
      userId = existing[0]!.id;
    }
    farmerIds[f.uid] = userId;

    await db
      .insert(farmerProfiles)
      .values({
        userId,
        village: f.village,
        district: f.district,
        farmLocation: f.farmLocation,
        bio: f.bio,
        verified: true,
        isDemo: true,
      })
      .onConflictDoNothing();
  }

  // Demo consumer profile for reference
  const demoConsumerRes = await db
    .insert(users)
    .values({
      uid: 'demo-consumer-blr-1',
      email: 'ananya.bengaluru@demo.raithaconnect.in',
      passwordHash: null,
      role: 'consumer',
      fullName: 'Ananya Rao (Demo Consumer)',
      mobileNumber: '9845099801',
      isActive: true,
    })
    .onConflictDoNothing()
    .returning();

  if (demoConsumerRes[0]) {
    await db
      .insert(consumerProfiles)
      .values({
        userId: demoConsumerRes[0].id,
        deliveryAddress: '14, 3rd Cross, Indiranagar Stage 2',
        villageOrTown: 'Bengaluru',
        district: 'Bengaluru Urban',
        pinCode: '560038',
        isDemo: true,
      })
      .onConflictDoNothing();
  }

  const today = new Date().toISOString().slice(0, 10);
  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);

  const fKolar = farmerIds['demo-farmer-kolar-1']!;
  const fMandya = farmerIds['demo-farmer-mandya-2']!;
  const fBelagavi = farmerIds['demo-farmer-belagavi-3']!;
  const fHassan = farmerIds['demo-farmer-hassan-4']!;

  await db.insert(products).values([
    {
      farmerId: fKolar,
      categoryId: catMap.get('fresh-vegetables')!,
      name: 'Nati Tomatoes',
      nameKn: 'ನಾಟಿ ಟೊಮೆಟೊ',
      unit: 'kg',
      pricePerUnit: 28,
      availableQty: 140,
      harvestDate: today,
      description: 'Vine-ripened tangy Karnataka Nati tomatoes harvested at sunrise in Vemagal.',
      farmLocation: 'Vemagal Hobli, Kolar',
      district: 'Kolar',
      imageUrl: '/src/assets/images/veg_tomatoes_crate_1796129011861.jpg',
      isAvailable: true,
      isSeasonal: true,
      isDemo: true,
    },
    {
      farmerId: fMandya,
      categoryId: catMap.get('fresh-vegetables')!,
      name: 'Hybrid Tomatoes',
      nameKn: 'ಹೈಬ್ರಿಡ್ ಟೊಮೆಟೊ',
      unit: 'kg',
      pricePerUnit: 32,
      availableQty: 95,
      harvestDate: today,
      description: 'Firm, fleshy tomatoes ideal for curries, salads, and kitchen gravies.',
      farmLocation: 'Maddur, Mandya',
      district: 'Mandya',
      imageUrl: '/src/assets/images/veg_tomatoes_crate_1796129011861.jpg',
      isAvailable: true,
      isSeasonal: true,
      isDemo: true,
    },
    {
      farmerId: fHassan,
      categoryId: catMap.get('fresh-vegetables')!,
      name: 'Farm Tomatoes',
      nameKn: 'ತೋಟದ ಟೊಮೆಟೊ',
      unit: 'kg',
      pricePerUnit: 35,
      availableQty: 60,
      harvestDate: yesterday,
      description: 'Hill-grown red tomatoes with balanced sweetness and thick skin for longer shelf life.',
      farmLocation: 'Alur, Hassan',
      district: 'Hassan',
      imageUrl: '/src/assets/images/veg_tomatoes_crate_1796129011861.jpg',
      isAvailable: true,
      isSeasonal: false,
      isDemo: true,
    },
    {
      farmerId: fBelagavi,
      categoryId: catMap.get('root-tubers')!,
      name: 'Red Onions',
      nameKn: 'ಕೆಂಪು ಈರುಳ್ಳಿ',
      unit: 'kg',
      pricePerUnit: 42,
      availableQty: 220,
      harvestDate: yesterday,
      description: 'Pungent, well-cured North Karnataka red onions sorted by uniform medium size.',
      farmLocation: 'Bailhongal, Belagavi',
      district: 'Belagavi',
      imageUrl: '/src/assets/images/veg_onions_potatoes_1796129012912.jpg',
      isAvailable: true,
      isSeasonal: false,
      isDemo: true,
    },
    {
      farmerId: fHassan,
      categoryId: catMap.get('root-tubers')!,
      name: 'Hassan Potatoes',
      nameKn: 'ಆಲೂಗಡ್ಡೆ',
      unit: 'kg',
      pricePerUnit: 36,
      availableQty: 180,
      harvestDate: yesterday,
      description: 'Freshly dug, thin-skinned sandy-loam potatoes with earthy flavor.',
      farmLocation: 'Alur, Hassan',
      district: 'Hassan',
      imageUrl: '/src/assets/images/veg_onions_potatoes_1796129012912.jpg',
      isAvailable: true,
      isSeasonal: true,
      isDemo: true,
    },
    {
      farmerId: fHassan,
      categoryId: catMap.get('root-tubers')!,
      name: 'Ooty-Style Carrots',
      nameKn: 'ಕ್ಯಾರೆಟ್',
      unit: 'kg',
      pricePerUnit: 54,
      availableQty: 75,
      harvestDate: today,
      description: 'Crisp, sweet deep-orange carrots washed in cold farm water.',
      farmLocation: 'Sakleshpur Road, Hassan',
      district: 'Hassan',
      imageUrl: '/src/assets/images/veg_root_carrots_beans_1796129012674.jpg',
      isAvailable: true,
      isSeasonal: true,
      isDemo: true,
    },
    {
      farmerId: fKolar,
      categoryId: catMap.get('fresh-vegetables')!,
      name: 'French Beans',
      nameKn: 'ಹುರುಳಿಕಾಯಿ',
      unit: 'kg',
      pricePerUnit: 58,
      availableQty: 65,
      harvestDate: today,
      description: 'Tender, snap-fresh green beans picked early morning.',
      farmLocation: 'Vemagal Hobli, Kolar',
      district: 'Kolar',
      imageUrl: '/src/assets/images/veg_root_carrots_beans_1796129012674.jpg',
      isAvailable: true,
      isSeasonal: true,
      isDemo: true,
    },
    {
      farmerId: fKolar,
      categoryId: catMap.get('fresh-vegetables')!,
      name: "Ladies' Finger (Bhindi)",
      nameKn: 'ಬೆಂಡೆಕಾಯಿ',
      unit: 'kg',
      pricePerUnit: 46,
      availableQty: 50,
      harvestDate: today,
      description: 'Soft, young okra pods free from tough fibers.',
      farmLocation: 'Vemagal Hobli, Kolar',
      district: 'Kolar',
      imageUrl: '/src/assets/images/veg_greens_bundle_1796129012882.jpg',
      isAvailable: true,
      isSeasonal: false,
      isDemo: true,
    },
    {
      farmerId: fKolar,
      categoryId: catMap.get('fresh-vegetables')!,
      name: 'Guntur Green Chillies',
      nameKn: 'ಹಸಿರು ಮೆಣಸಿನಕಾಯಿ',
      unit: 'kg',
      pricePerUnit: 68,
      availableQty: 30,
      harvestDate: today,
      description: 'Aromatic, spicy farm-fresh green chillies.',
      farmLocation: 'Vemagal Hobli, Kolar',
      district: 'Kolar',
      imageUrl: '/src/assets/images/veg_greens_bundle_1796129012882.jpg',
      isAvailable: true,
      isSeasonal: false,
      isDemo: true,
    },
    {
      farmerId: fMandya,
      categoryId: catMap.get('leafy-greens')!,
      name: 'Palak (Spinach)',
      nameKn: 'ಪಾಲಕ್ ಸೊಪ್ಪು',
      unit: 'bunch',
      pricePerUnit: 20,
      availableQty: 90,
      harvestDate: today,
      description: 'Lush, tender spinach bunches tied with natural jute twine.',
      farmLocation: 'Maddur, Mandya',
      district: 'Mandya',
      imageUrl: '/src/assets/images/veg_greens_bundle_1796129012882.jpg',
      isAvailable: true,
      isSeasonal: true,
      isDemo: true,
    },
    {
      farmerId: fMandya,
      categoryId: catMap.get('leafy-greens')!,
      name: 'Fresh Coriander (Kothambari)',
      nameKn: 'ಕೊತ್ತಂಬರಿ ಸೊಪ್ಪು',
      unit: 'bunch',
      pricePerUnit: 15,
      availableQty: 120,
      harvestDate: today,
      description: 'Fragrant native coriander bunches with roots intact for longer freshness.',
      farmLocation: 'Maddur, Mandya',
      district: 'Mandya',
      imageUrl: '/src/assets/images/veg_greens_bundle_1796129012882.jpg',
      isAvailable: true,
      isSeasonal: true,
      isDemo: true,
    },
    {
      farmerId: fHassan,
      categoryId: catMap.get('fresh-vegetables')!,
      name: 'Green Cabbage',
      nameKn: 'ಎಲೆಕೋಸು',
      unit: 'piece',
      pricePerUnit: 30,
      availableQty: 80,
      harvestDate: today,
      description: 'Tightly packed, crisp sweet green cabbage heads (~800g each).',
      farmLocation: 'Alur, Hassan',
      district: 'Hassan',
      imageUrl: 'svg:cabbage',
      isAvailable: true,
      isSeasonal: true,
      isDemo: true,
    },
    {
      farmerId: fHassan,
      categoryId: catMap.get('fresh-vegetables')!,
      name: 'Snowball Cauliflower',
      nameKn: 'ಹೂಕೋಸು',
      unit: 'piece',
      pricePerUnit: 38,
      availableQty: 55,
      harvestDate: today,
      description: 'Creamy-white, compact cauliflower florets wrapped in fresh outer leaves.',
      farmLocation: 'Alur, Hassan',
      district: 'Hassan',
      imageUrl: 'svg:cauliflower',
      isAvailable: true,
      isSeasonal: true,
      isDemo: true,
    },
    {
      farmerId: fKolar,
      categoryId: catMap.get('fresh-vegetables')!,
      name: 'Purple Brinjal (Badanekayi)',
      nameKn: 'ಬದನೆಕಾಯಿ',
      unit: 'kg',
      pricePerUnit: 40,
      availableQty: 70,
      harvestDate: today,
      description: 'Glossy Karnataka brinjals ideal for ennegayi and sambar.',
      farmLocation: 'Vemagal Hobli, Kolar',
      district: 'Kolar',
      imageUrl: 'svg:brinjal',
      isAvailable: true,
      isSeasonal: false,
      isDemo: true,
    },
    {
      farmerId: fMandya,
      categoryId: catMap.get('fresh-vegetables')!,
      name: 'Desi Cucumber (Southekayi)',
      nameKn: 'ಸೌತೆಕಾಯಿ',
      unit: 'kg',
      pricePerUnit: 34,
      availableQty: 65,
      harvestDate: today,
      description: 'Cooling, crunchy country cucumbers grown along river-irrigated trellises.',
      farmLocation: 'Maddur, Mandya',
      district: 'Mandya',
      imageUrl: 'svg:cucumber',
      isAvailable: true,
      isSeasonal: true,
      isDemo: true,
    },
    {
      farmerId: fMandya,
      categoryId: catMap.get('grains-millets')!,
      name: 'Organic Finger Millet (Ragi)',
      nameKn: 'ರಾಗಿ',
      unit: 'kg',
      pricePerUnit: 52,
      availableQty: 300,
      harvestDate: yesterday,
      description: 'Sun-dried, stone-cleaned Indaf-9 finger millet from Mandya dryland plots.',
      farmLocation: 'Maddur, Mandya',
      district: 'Mandya',
      imageUrl: '/src/assets/images/grain_ragi_rice_coconut_1796129012040.jpg',
      isAvailable: true,
      isSeasonal: false,
      isDemo: true,
    },
    {
      farmerId: fMandya,
      categoryId: catMap.get('grains-millets')!,
      name: 'Aged Sona Masoori Rice',
      nameKn: 'ಸೋನಾ ಮಸೂರಿ ಅಕ್ಕಿ',
      unit: 'kg',
      pricePerUnit: 64,
      availableQty: 400,
      harvestDate: yesterday,
      description: '12-month aged single-polish Sona Masoori rice from Cauvery command area.',
      farmLocation: 'Maddur, Mandya',
      district: 'Mandya',
      imageUrl: '/src/assets/images/grain_ragi_rice_coconut_1796129012040.jpg',
      isAvailable: true,
      isSeasonal: false,
      isDemo: true,
    },
    {
      farmerId: fBelagavi,
      categoryId: catMap.get('grains-millets')!,
      name: 'Golden Sweet Maize',
      nameKn: 'ಮೆಕ್ಕೆಜೋಳ',
      unit: 'kg',
      pricePerUnit: 35,
      availableQty: 150,
      harvestDate: today,
      description: 'Sweet, plump golden maize cobs harvested at peak milk stage.',
      farmLocation: 'Bailhongal, Belagavi',
      district: 'Belagavi',
      imageUrl: '/src/assets/images/grain_ragi_rice_coconut_1796129012040.jpg',
      isAvailable: true,
      isSeasonal: true,
      isDemo: true,
    },
    {
      farmerId: fMandya,
      categoryId: catMap.get('coconut-staples')!,
      name: 'Mandya Tender & Culinary Coconut',
      nameKn: 'ತೆಂಗಿನಕಾಯಿ',
      unit: 'piece',
      pricePerUnit: 36,
      availableQty: 180,
      harvestDate: today,
      description: 'Thick-kernel coconuts directly from Maddur palm groves.',
      farmLocation: 'Maddur, Mandya',
      district: 'Mandya',
      imageUrl: '/src/assets/images/grain_ragi_rice_coconut_1796129012040.jpg',
      isAvailable: true,
      isSeasonal: false,
      isDemo: true,
    },
  ]);

  await db.insert(marketBenchmarks).values([
    {
      cropName: 'Tomatoes',
      cropNameKn: 'ಟೊಮೆಟೊ',
      mandiName: 'Bengaluru KR Market / APMC (Demo Benchmark)',
      minPrice: 24,
      modalPrice: 32,
      maxPrice: 40,
      unit: 'kg',
      sourceNote: 'Sample Demonstration APMC Benchmark (Not live external feed)',
      recordedDate: today,
    },
    {
      cropName: 'Red Onions',
      cropNameKn: 'ಕೆಂಪು ಈರುಳ್ಳಿ',
      mandiName: 'Yeshwanthpur APMC (Demo Benchmark)',
      minPrice: 36,
      modalPrice: 44,
      maxPrice: 52,
      unit: 'kg',
      sourceNote: 'Sample Demonstration APMC Benchmark (Not live external feed)',
      recordedDate: today,
    },
    {
      cropName: 'Potatoes',
      cropNameKn: 'ಆಲೂಗಡ್ಡೆ',
      mandiName: 'Hassan APMC (Demo Benchmark)',
      minPrice: 30,
      modalPrice: 36,
      maxPrice: 44,
      unit: 'kg',
      sourceNote: 'Sample Demonstration APMC Benchmark (Not live external feed)',
      recordedDate: today,
    },
    {
      cropName: 'Carrots',
      cropNameKn: 'ಕ್ಯಾರೆಟ್',
      mandiName: 'Binny Mill Mandi (Demo Benchmark)',
      minPrice: 45,
      modalPrice: 56,
      maxPrice: 65,
      unit: 'kg',
      sourceNote: 'Sample Demonstration APMC Benchmark (Not live external feed)',
      recordedDate: today,
    },
    {
      cropName: 'French Beans',
      cropNameKn: 'ಹುರುಳಿಕಾಯಿ',
      mandiName: 'Kolar APMC (Demo Benchmark)',
      minPrice: 50,
      modalPrice: 60,
      maxPrice: 70,
      unit: 'kg',
      sourceNote: 'Sample Demonstration APMC Benchmark (Not live external feed)',
      recordedDate: today,
    },
    {
      cropName: 'Ragi (Finger Millet)',
      cropNameKn: 'ರಾಗಿ',
      mandiName: 'Mandya APMC (Demo Benchmark)',
      minPrice: 44,
      modalPrice: 50,
      maxPrice: 58,
      unit: 'kg',
      sourceNote: 'Sample Demonstration APMC Benchmark (Not live external feed)',
      recordedDate: today,
    },
    {
      cropName: 'Sona Masoori Rice',
      cropNameKn: 'ಸೋನಾ ಮಸೂರಿ ಅಕ್ಕಿ',
      mandiName: 'Raichur / Mandya Mandi (Demo Benchmark)',
      minPrice: 56,
      modalPrice: 64,
      maxPrice: 72,
      unit: 'kg',
      sourceNote: 'Sample Demonstration APMC Benchmark (Not live external feed)',
      recordedDate: today,
    },
  ]);
}
