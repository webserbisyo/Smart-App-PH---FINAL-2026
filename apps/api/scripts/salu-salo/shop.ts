// Salu-Salo Kitchen & Catering, the catering sample shop (founder 2026-12-30). Everything here is a made-up demo:
// the phone, address and handles are placeholders from the founder's setup doc, and every payment account is a
// sample that says "do not pay". Read by seed-catering.ts only. Photos come from the founder's Drive folder
// (photos.tsv), downloaded and shrunk by the workflow before the script runs.

export const SLUG = 'salu-salo';
export const OWNER_EMAIL = 'morales.juanmiguel0729+catering@gmail.com';
export const OWNER_NAME = 'Clarissa Mendoza-Reyes';

export const SHOP = {
  name: 'Salu-Salo Kitchen & Catering',
  city: 'Imus',
  tagline: 'Fiesta-ready trays, packed meals and full-service catering',
  about:
    'Home-style Filipino party trays, bilaos, office packed meals and full buffet catering from our kitchen in Imus, Cavite. ' +
    'We deliver to Imus, Bacoor, Dasmariñas, Las Piñas, Muntinlupa and Metro Manila South. ' +
    'Ready trays need 4 hours. Event packages need 2 to 14 days, and a 50% downpayment locks your date.',
  brandColor: '#9E2A2B',
  pageColor: '#FAF3E0',
  appName: 'Salu-Salo',
  announcement: 'Booking a party? Order 3 days ahead. A 50% downpayment locks your date.',
  contact: {
    phone: '0917 555 0148',
    messengerUsername: 'salusalokitchenph',
    facebookUrl: 'https://www.facebook.com/salusalokitchenph',
    googleReviewUrl: null,
    address:
      'Unit 4B, Molino-Paliparan Commercial Arcade, Aguinaldo Hwy, Imus, Cavite 4103 (sample address)',
    showAddress: true,
    pin: { lat: 14.4064, lng: 120.9405 },
    pickupNote:
      'Pick up at the kitchen counter. Say your order number. Trays are ready 15 minutes before your time.',
  },
} as const;

/** Mon–Sat 8 AM–6 PM, Sunday 8 AM–4 PM (0 = Sunday). */
export const HOURS = [
  { day: 0, open: '08:00', close: '16:00' },
  ...[1, 2, 3, 4, 5, 6].map((day) => ({ day, open: '08:00', close: '18:00' })),
] as const;

/** Van delivery by distance from the kitchen: from km, to km, fee in pesos. */
export const DISTANCE: readonly [number, number, number][] = [
  [0, 5, 150],
  [5, 10, 300],
  [10, 20, 500],
  [20, 35, 800],
];
export const FREE_DELIVERY_FROM = 20_000;
export const COD_MAX = 10_000;

export const CATEGORIES = [
  'Full-Service Catering Packages',
  'Appetizers & Finger Food Trays',
  'Beef & Pork Party Trays',
  'Chicken Party Trays',
  'Seafood & Vegetable Trays',
  'Pancit, Pasta & Noodles',
  'Rice Trays & Packed Meals',
  'Kakanin Bilaos & Desserts',
  'Drinks, Stations & Add-Ons',
] as const;
/** The category photos, in the same order. */
export const CATEGORY_PHOTOS = [
  'Cover_01_Full_Service_Catering_Packages_1x1.jpg',
  'Cover_02_Appetizers_and_Finger_Food_Trays_1x1.jpg',
  'Cover_03_Beef_and_Pork_Party_Trays_1x1.jpg',
  'Cover_04_Chicken_Party_Trays_1x1.jpg',
  'Cover_05_Seafood_and_Vegetable_Trays_1x1.jpg',
  'Cover_06_Pancit_Pasta_and_Noodles_1x1.jpg',
  'Cover_07_Rice_Trays_and_Corporate_Packed_Meals_1x1.jpg',
  'Cover_08_Kakanin_Bilaos_and_Desserts_1x1.jpg',
  'Cover_09_Drinks_Live_Stations_and_Event_Add_Ons_1x1.jpg',
] as const;

export const LOGO = 'A_Brand_Logo_Salu-Salo_1024x1024.png';
export const COVER = 'B_Storefront_Cover_Salu-Salo_16x9.jpg';

/** Add-on groups: name, min, max, options [name, pesos, default]. */
export const GROUPS: readonly {
  name: string;
  min: number;
  max: number;
  options: readonly [string, number, boolean][];
}[] = [
  {
    name: 'Spice level',
    min: 1,
    max: 1,
    options: [
      ['Mild', 0, true],
      ['Spicy', 0, false],
    ],
  },
  {
    name: 'Packed meal main',
    min: 1,
    max: 1,
    options: [
      ['Chicken adobo', 0, true],
      ['Fried chicken', 0, false],
      ['Pork menudo', 0, false],
    ],
  },
  {
    name: 'Add a drink',
    min: 0,
    max: 1,
    options: [
      ['Bottled water', 20, false],
      ['Bottled juice', 30, false],
    ],
  },
  {
    name: 'Merienda drink',
    min: 1,
    max: 1,
    options: [
      ['Calamansi juice', 0, true],
      ['Iced tea', 0, false],
    ],
  },
  {
    name: 'Iced tea sweetness',
    min: 1,
    max: 1,
    options: [
      ['Regular', 0, true],
      ['Less sweet', 0, false],
    ],
  },
  { name: 'Add crispy tofu', min: 0, max: 1, options: [['Crispy tofu', 150, false]] },
  { name: 'Add yema dip', min: 0, max: 1, options: [['Yema / dulce de leche dip', 80, false]] },
  {
    name: 'Event extras',
    min: 0,
    max: 2,
    options: [
      ['Extra chafing warmer', 350, false],
      ['Extra food attendant (4 hrs)', 1200, false],
    ],
  },
];

export const LARGE_SIZE = {
  medium: 'Medium (10–15 pax)',
  large: 'Large (20–25 pax)',
  markup: 0.7,
} as const;

export interface CateringItem {
  cat: number;
  name: string;
  price: number;
  notice: number;
  /** Adds the Medium / Large choice (Large about 70% more). */
  large: boolean;
  groups: readonly string[];
  text: string;
  photo: string;
  limit?: number;
  featured?: boolean;
  isNew?: boolean;
}

const tray = (n: string) => `${n} Good for 10 to 15 pax.`;

export const ITEMS: readonly CateringItem[] = [
  // 1 Full-Service Catering Packages
  {
    cat: 1,
    name: 'Classic Pinoy Fiesta Buffet',
    price: 480,
    notice: 5,
    large: false,
    groups: ['Event extras'],
    limit: 2,
    featured: true,
    photo: 'Cat01_01_Classic_Pinoy_Fiesta_Buffet_1x1.jpg',
    text: 'Price per pax, minimum 30 pax. Beef caldereta, crispy lechon kawali, pancit canton-bihon, steamed jasmine rice, leche flan and red iced tea, with basic skirting and chafers.',
  },
  {
    cat: 1,
    name: 'Corporate Executive Lunch',
    price: 650,
    notice: 3,
    large: false,
    groups: ['Event extras'],
    limit: 2,
    photo: 'Cat01_02_Corporate_Executive_Lunch_1x1.jpg',
    text: 'Price per pax, minimum 30 pax. Chicken inasal, beef salpicao, panko fish fillet with tartar dip, green salad, creamy mushroom pasta, steamed rice and leche flan cups, in stainless roll-top chafers.',
  },
  {
    cat: 1,
    name: 'Kiddie Party & Baptism Package',
    price: 420,
    notice: 5,
    large: false,
    groups: ['Event extras'],
    limit: 2,
    photo: 'Cat01_03_Kiddie_Party_and_Baptism_1x1.jpg',
    text: 'Price per pax, minimum 30 pax. Sweet Pinoy spaghetti, buttered fried chicken, lumpiang shanghai, pork BBQ skewers, vanilla cupcakes and chilled mango juice cups.',
  },
  {
    cat: 1,
    name: 'Silver Wedding / Debut Spread',
    price: 1150,
    notice: 14,
    large: false,
    groups: ['Event extras'],
    limit: 1,
    photo: 'Cat01_04_Silver_Wedding_Debut_Spread_1x1.jpg',
    text: 'Price per pax, minimum 50 pax. Appetizer tartlets, carved herb-crusted beef roast with gravy, baked fish fillet, truffle mushroom pasta, plated desserts and leche flan, with ivory linen, florals and uniformed waitstaff.',
  },
  {
    cat: 1,
    name: 'Intimate House Handaan (20 Pax Set)',
    price: 9500,
    notice: 2,
    large: false,
    groups: ['Event extras'],
    limit: 3,
    featured: true,
    photo: 'Cat01_05_Intimate_House_Handaan_20Pax_1x1.jpg',
    text: 'One set for 20 pax, ready to set on wire chafing racks: oxtail kare-kare with bagoong, lechon kawali, pancit malabon bilao, chicken cordon bleu, steamed rice and buko pandan salad.',
  },
  {
    cat: 1,
    name: 'Debutant & Milestone Grazing Table',
    price: 18500,
    notice: 7,
    large: false,
    groups: ['Event extras'],
    limit: 1,
    isNew: true,
    photo: 'Cat01_06_Debutant_Milestone_Grazing_Table_1x1.jpg',
    text: 'One table for 50 pax. Cheeses, charcuterie, fruits and crackers with Filipino bites: shanghai and pork BBQ skewers, sapin-sapin, cheese puto, mini pandesal sliders, kesong puti and sweet chili dips.',
  },
  // 2 Appetizers & Finger Food Trays
  {
    cat: 2,
    name: 'Crispy Lumpiang Shanghai Bites',
    price: 850,
    notice: 0,
    large: false,
    groups: [],
    photo: 'Cat02_01_Crispy_Lumpiang_Shanghai_1x1.jpg',
    text: tray('60 golden pork and carrot spring rolls, sliced, with sweet chili dip.'),
  },
  {
    cat: 2,
    name: 'Grilled Pork BBQ Skewers',
    price: 950,
    notice: 0,
    large: false,
    groups: [],
    photo: 'Cat02_02_Grilled_Pork_BBQ_Skewers_1x1.jpg',
    text: tray('30 sweet-savory glazed pork skewers with calamansi and spiced onion vinegar.'),
  },
  {
    cat: 2,
    name: 'Fresh Lumpiang Ubod w/ Peanut Sauce',
    price: 1150,
    notice: 1,
    large: false,
    groups: [],
    photo: 'Cat02_03_Fresh_Lumpiang_Ubod_1x1.jpg',
    text: tray(
      '20 soft egg-crepe rolls with lettuce, heart of palm, carrots and crushed peanuts, with sweet garlic-peanut sauce on the side.',
    ),
  },
  {
    cat: 2,
    name: 'Cheesy Beef & Salsa Nachos Tray',
    price: 900,
    notice: 0,
    large: false,
    groups: [],
    photo: 'Cat02_04_Cheesy_Beef_Salsa_Nachos_1x1.jpg',
    text: tray(
      'Crispy corn chips packed dry, with 3 cups on the side: beef chili, cheddar sauce and tomato-jalapeño salsa.',
    ),
  },
  {
    cat: 2,
    name: 'Kropek & Sinuglaw Tasting Cups',
    price: 1250,
    notice: 1,
    large: false,
    groups: [],
    photo: 'Cat02_05_Kropek_and_Sinuglaw_Tasting_Cups_1x1.jpg',
    text: tray(
      '30 tasting cups of grilled pork belly and citrus-cured fish kinilaw, with crisp prawn crackers.',
    ),
  },
  {
    cat: 2,
    name: 'Chicken Empanada Flaky Bites',
    price: 780,
    notice: 1,
    large: false,
    groups: [],
    photo: 'Cat02_06_Chicken_Empanada_Flaky_Bites_1x1.jpg',
    text: tray(
      '30 baked crescent pastries filled with chicken, potatoes, carrots, raisins and peas.',
    ),
  },
  {
    cat: 2,
    name: 'Corn & Shrimp Okoy w/ Spiced Vinegar',
    price: 1100,
    notice: 1,
    large: false,
    groups: [],
    photo: 'Cat02_07_Corn_and_Shrimp_Okoy_1x1.jpg',
    text: tray(
      '40 lacy crispy fritters with small shrimp, sweet corn and bean sprouts, with garlic-chili cane vinegar.',
    ),
  },
  // 3 Beef & Pork Party Trays
  {
    cat: 3,
    name: 'Slow-Braised Beef Caldereta',
    price: 1850,
    notice: 2,
    large: true,
    groups: ['Spice level'],
    photo: 'Cat03_01_Beef_Caldereta_1x1.jpg',
    text: 'Beef stew in rich tomato-liver sauce with potatoes, carrots, bell peppers, green olives and melted cheese.',
  },
  {
    cat: 3,
    name: 'Oxtail & Beef Kare-Kare',
    price: 2200,
    notice: 2,
    large: true,
    groups: [],
    photo: 'Cat03_02_Oxtail_and_Beef_Kare_Kare_1x1.jpg',
    text: 'Tender oxtail, beef and tripe in creamy peanut sauce with eggplant, sitaw, pechay and banana blossom. Bagoong alamang on the side.',
  },
  {
    cat: 3,
    name: 'Crispy Lechon Kawali Tray',
    price: 1600,
    notice: 0,
    large: true,
    groups: [],
    featured: true,
    photo: 'Cat03_03_Crispy_Lechon_Kawali_1x1.jpg',
    text: 'Golden crackling pork belly slices with liver sauce, spiced vinegar and calamansi.',
  },
  {
    cat: 3,
    name: 'Crunchy Pork Belly Sisig',
    price: 1500,
    notice: 0,
    large: true,
    groups: ['Spice level'],
    photo: 'Cat03_04_Crunchy_Pork_Belly_Sisig_1x1.jpg',
    text: 'Crisp chopped pork belly with chicharon crumbles, red onions, chilies and calamansi.',
  },
  {
    cat: 3,
    name: 'Beef Morcon Fiesta Roll',
    price: 2300,
    notice: 2,
    large: true,
    groups: [],
    photo: 'Cat03_05_Beef_Morcon_1x1.jpg',
    text: 'Sliced beef roll stuffed with egg, carrots, pickles and sausage, in tomato gravy with peas and bell peppers.',
  },
  {
    cat: 3,
    name: 'Classic Pork Menudo',
    price: 1500,
    notice: 1,
    large: true,
    groups: [],
    photo: 'Cat03_06_Pork_Menudo_1x1.jpg',
    text: 'Pork and liver in rich tomato sauce with chorizo, potatoes, carrots, red bell pepper, peas and raisins.',
  },
  {
    cat: 3,
    name: 'Beef Salpicao w/ Toasted Garlic',
    price: 1850,
    notice: 1,
    large: true,
    groups: [],
    photo: 'Cat03_07_Beef_Salpicao_1x1.jpg',
    text: 'Seared beef cubes in butter-Worcestershire glaze, topped with toasted garlic and scallions.',
  },
  {
    cat: 3,
    name: 'Honey-Glazed Roasted Pork Belly',
    price: 1650,
    notice: 2,
    large: true,
    groups: [],
    photo: 'Cat03_08_Honey_Glazed_Pork_Belly_1x1.jpg',
    text: 'Crispy sliced pork belly brushed with sweet garlic-honey glaze, with toasted garlic and calamansi.',
  },
  // 4 Chicken Party Trays
  {
    cat: 4,
    name: 'Bacolod-Style Chicken Inasal',
    price: 1400,
    notice: 1,
    large: true,
    groups: [],
    photo: 'Cat04_01_Bacolod_Chicken_Inasal_1x1.jpg',
    text: 'Annatto-calamansi grilled chicken quarters with chicken oil, spiced vinegar, calamansi and chilies.',
  },
  {
    cat: 4,
    name: 'Chicken Cordon Bleu w/ Cream Sauce',
    price: 1500,
    notice: 1,
    large: true,
    groups: [],
    photo: 'Cat04_02_Chicken_Cordon_Bleu_1x1.jpg',
    text: 'Crispy panko chicken rolls with ham and melted cheese, sliced, with a cup of herbed cream sauce.',
  },
  {
    cat: 4,
    name: 'Classic Buttered Fried Chicken',
    price: 1400,
    notice: 0,
    large: true,
    groups: [],
    photo: 'Cat04_03_Buttered_Fried_Chicken_1x1.jpg',
    text: 'Golden crispy chicken brushed with butter, with a cup of brown gravy.',
  },
  {
    cat: 4,
    name: 'Baked Rosemary & Garlic Chicken',
    price: 1550,
    notice: 1,
    large: true,
    groups: [],
    photo: 'Cat04_04_Rosemary_and_Garlic_Chicken_1x1.jpg',
    text: 'Oven-roasted chicken quarters with whole roasted garlic, rosemary and lemon in herb jus.',
  },
  {
    cat: 4,
    name: 'Sweet & Spicy K-BBQ Wings Tray',
    price: 1250,
    notice: 0,
    large: true,
    groups: ['Spice level'],
    isNew: true,
    photo: 'Cat04_05_K_BBQ_Wings_1x1.jpg',
    text: 'Double-fried wings in sweet-spicy Korean glaze with sesame, scallions and calamansi.',
  },
  {
    cat: 4,
    name: 'Honey Garlic Chicken Wings',
    price: 1200,
    notice: 0,
    large: true,
    groups: [],
    photo: 'Cat04_06_Honey_Garlic_Wings_1x1.jpg',
    text: 'Sticky honey garlic wings topped with toasted garlic, sesame seeds and chives.',
  },
  {
    cat: 4,
    name: 'Creamy Chicken Pastel w/ Puff Crust',
    price: 1450,
    notice: 2,
    large: true,
    groups: [],
    photo: 'Cat04_07_Creamy_Chicken_Pastel_1x1.jpg',
    text: 'Creamy chicken, chorizo, mushrooms, quail eggs, potatoes, carrots and peas under a flaky puff pastry crust.',
  },
  // 5 Seafood & Vegetable Trays
  {
    cat: 5,
    name: 'Sweet & Sour Crispy Fish Fillet',
    price: 1350,
    notice: 1,
    large: true,
    groups: [],
    photo: 'Cat05_01_Sweet_and_Sour_Fish_Fillet_1x1.jpg',
    text: 'Battered cream dory in sweet-tangy sauce with pineapple, bell peppers and carrots.',
  },
  {
    cat: 5,
    name: 'Crispy Fish Fillet w/ Tartar Dip',
    price: 1350,
    notice: 0,
    large: true,
    groups: [],
    photo: 'Cat05_02_Fish_Fillet_with_Tartar_Dip_1x1.jpg',
    text: 'Panko fish fillet strips with lemon wedges and a cup of herb tartar sauce.',
  },
  {
    cat: 5,
    name: 'Buttered Garlic Shrimp (Halabos)',
    price: 1950,
    notice: 1,
    large: true,
    groups: ['Spice level'],
    photo: 'Cat05_03_Buttered_Garlic_Shrimp_1x1.jpg',
    text: 'Shell-on prawns in lemon-garlic butter with toasted garlic, chilies and calamansi.',
  },
  {
    cat: 5,
    name: 'Rellenong Bangus (Stuffed Milkfish)',
    price: 1650,
    notice: 2,
    large: false,
    groups: [],
    photo: 'Cat05_04_Rellenong_Bangus_1x1.jpg',
    text: tray(
      '2 whole deboned milkfish stuffed with flaked fish, carrots, peas and raisins, sliced, with spiced vinegar.',
    ),
  },
  {
    cat: 5,
    name: 'Chopsuey w/ Quail Eggs & Shrimp',
    price: 1150,
    notice: 0,
    large: true,
    groups: [],
    photo: 'Cat05_05_Chopsuey_1x1.jpg',
    text: 'Stir-fried broccoli, cauliflower, snow peas, baby corn, carrots and mushrooms with pork, shrimp and quail eggs.',
  },
  {
    cat: 5,
    name: 'Vegetable Kare-Kare',
    price: 1100,
    notice: 1,
    large: true,
    groups: ['Add crispy tofu'],
    photo: 'Cat05_06_Vegetable_Kare_Kare_1x1.jpg',
    text: 'Creamy peanut stew with eggplant, sitaw, okra, pechay and banana blossom. Bagoong alamang on the side.',
  },
  {
    cat: 5,
    name: 'Buttered Mixed Veggies & Corn',
    price: 950,
    notice: 0,
    large: true,
    groups: [],
    photo: 'Cat05_07_Buttered_Mixed_Veggies_1x1.jpg',
    text: 'Garlic-buttered broccoli, cauliflower, carrots, green beans, mushrooms, sweet corn and peas.',
  },
  // 6 Pancit, Pasta & Noodles
  {
    cat: 6,
    name: 'Special Pancit Malabon Bilao',
    price: 1350,
    notice: 1,
    large: false,
    groups: [],
    featured: true,
    photo: 'Cat06_01_Pancit_Malabon_Bilao_1x1.jpg',
    text: tray(
      'Thick rice noodles in shrimp-annatto sauce with shrimp, squid, tinapa flakes, pork, chicharon, egg and calamansi.',
    ),
  },
  {
    cat: 6,
    name: 'Classic Pancit Canton-Bihon Mix',
    price: 950,
    notice: 0,
    large: true,
    groups: [],
    photo: 'Cat06_02_Pancit_Canton_Bihon_Mix_1x1.jpg',
    text: 'Canton and bihon noodles with pork, chicken, shrimp, snow peas, cabbage, carrots, mushrooms and calamansi.',
  },
  {
    cat: 6,
    name: 'Sotanghon Guisado w/ Shredded Chicken',
    price: 1100,
    notice: 1,
    large: true,
    groups: [],
    photo: 'Cat06_03_Sotanghon_Guisado_1x1.jpg',
    text: 'Glass noodles with shredded chicken, Chinese sausage, wood-ear mushrooms, carrots, cabbage and toasted garlic.',
  },
  {
    cat: 6,
    name: 'Pinoy-Style Sweet & Meaty Spaghetti',
    price: 1100,
    notice: 0,
    large: true,
    groups: [],
    photo: 'Cat06_04_Pinoy_Sweet_and_Meaty_Spaghetti_1x1.jpg',
    text: 'Sweet tomato sauce with ground beef, ham, red hotdogs and lots of grated cheese.',
  },
  {
    cat: 6,
    name: 'Creamy Carbonara w/ Bacon Bits',
    price: 1300,
    notice: 1,
    large: true,
    groups: [],
    photo: 'Cat06_05_Creamy_Carbonara_1x1.jpg',
    text: 'Creamy fettuccine with chicken, mushrooms, crispy bacon bits and parmesan.',
  },
  {
    cat: 6,
    name: 'Cheesy Baked Macaroni Tray',
    price: 1250,
    notice: 1,
    large: true,
    groups: [],
    photo: 'Cat06_06_Cheesy_Baked_Macaroni_1x1.jpg',
    text: 'Meaty elbow macaroni with hotdogs under a bubbly browned cheese crust.',
  },
  {
    cat: 6,
    name: 'Meaty Beef Lasagna Tray',
    price: 1450,
    notice: 2,
    large: true,
    groups: [],
    photo: 'Cat06_07_Beef_Lasagna_1x1.jpg',
    text: 'Pasta layers with beef bolognese, creamy béchamel and browned mozzarella.',
  },
  // 7 Rice Trays & Packed Meals
  {
    cat: 7,
    name: 'Steamed Jasmine Rice Tray',
    price: 500,
    notice: 0,
    large: true,
    groups: [],
    photo: 'Cat07_01_Steamed_Jasmine_Rice_1x1.jpg',
    text: 'Fluffy jasmine rice with knotted pandan leaves.',
  },
  {
    cat: 7,
    name: 'Golden Garlic Fried Rice Tray',
    price: 700,
    notice: 0,
    large: true,
    groups: [],
    photo: 'Cat07_02_Garlic_Fried_Rice_1x1.jpg',
    text: 'Sinangag topped with crispy toasted garlic and scallions.',
  },
  {
    cat: 7,
    name: 'Classic Java Rice Tray',
    price: 700,
    notice: 0,
    large: true,
    groups: [],
    photo: 'Cat07_03_Java_Rice_1x1.jpg',
    text: 'Annatto-turmeric fiesta rice with toasted garlic and spring onions.',
  },
  {
    cat: 7,
    name: 'Bagoong Fried Rice Tray',
    price: 750,
    notice: 1,
    large: true,
    groups: [],
    photo: 'Cat07_04_Bagoong_Fried_Rice_1x1.jpg',
    text: 'Shrimp-paste fried rice with green mango, pork bits, egg ribbons, chicharon, red onions and calamansi.',
  },
  {
    cat: 7,
    name: 'Budget Seminar Packed Meal',
    price: 180,
    notice: 1,
    large: false,
    groups: ['Packed meal main', 'Add a drink'],
    photo: 'Cat07_05_Budget_Seminar_Meal_1x1.jpg',
    text: 'Price per box, minimum 20 boxes. Your main with egg, pancit canton, steamed rice, mini lumpiang shanghai with dip and a fruit slice.',
  },
  {
    cat: 7,
    name: 'Classic Office Bento Box',
    price: 265,
    notice: 1,
    large: false,
    groups: ['Add a drink'],
    featured: true,
    photo: 'Cat07_06_Classic_Office_Bento_1x1.jpg',
    text: 'Price per box, minimum 15 boxes. Grilled pork belly, fried chicken leg, chopsuey, garlic rice, lumpiang shanghai and salted egg with tomato.',
  },
  {
    cat: 7,
    name: 'Executive Corporate Meal Box',
    price: 395,
    notice: 2,
    large: false,
    groups: ['Add a drink'],
    photo: 'Cat07_07_Executive_Meal_Box_1x1.jpg',
    text: 'Price per box, minimum 15 boxes. Beef caldereta, grilled fish and lumpia, buttered veggies, java rice, side noodles, leche flan cup, fresh fruit and wooden cutlery.',
  },
  {
    cat: 7,
    name: 'All-Day Merienda Box',
    price: 195,
    notice: 1,
    large: false,
    groups: ['Merienda drink'],
    photo: 'Cat07_08_All_Day_Merienda_Box_1x1.jpg',
    text: 'Price per box, minimum 20 boxes. Mini pancit malabon, 3 lumpiang shanghai with dip, chicken empanada, bibingka slice and a chilled drink.',
  },
  // 8 Kakanin Bilaos & Desserts
  {
    cat: 8,
    name: 'Mixed Fiesta Kakanin Bilao',
    price: 1000,
    notice: 1,
    large: false,
    groups: [],
    featured: true,
    photo: 'Cat08_01_Mixed_Fiesta_Kakanin_Bilao_1x1.jpg',
    text: tray(
      'Banana-leaf bilao of sapin-sapin, biko with latik, kuchinta, cheese puto, cassava, ube halaya and pichi-pichi.',
    ),
  },
  {
    cat: 8,
    name: 'Cheesy Puto & Kuchinta Duo Bilao',
    price: 750,
    notice: 1,
    large: false,
    groups: ['Add yema dip'],
    photo: 'Cat08_02_Puto_and_Kuchinta_Duo_1x1.jpg',
    text: tray('Cheese-topped puto and amber kuchinta with a bowl of fresh grated coconut.'),
  },
  {
    cat: 8,
    name: 'Classic Whole Leche Flan (3-Pack)',
    price: 650,
    notice: 1,
    large: false,
    groups: [],
    photo: 'Cat08_03_Leche_Flan_3_Pack_1x1.jpg',
    text: 'Three silky egg-custard flans in golden caramel, in oval llaneras.',
  },
  {
    cat: 8,
    name: 'Creamy Buko Pandan Salad Tub',
    price: 850,
    notice: 1,
    large: true,
    groups: [],
    photo: 'Cat08_04_Buko_Pandan_Salad_1x1.jpg',
    text: 'Young coconut, pandan jelly, sago, nata de coco and cheese in sweet cream.',
  },
  {
    cat: 8,
    name: 'Mango Tapioca / Float Tray',
    price: 850,
    notice: 1,
    large: true,
    groups: [],
    photo: 'Cat08_05_Mango_Tapioca_Float_1x1.jpg',
    text: 'Chilled cream with ripe Philippine mango, sago pearls and graham crumble.',
  },
  {
    cat: 8,
    name: 'Baked Cassava Cake Tray',
    price: 750,
    notice: 1,
    large: true,
    groups: [],
    photo: 'Cat08_06_Baked_Cassava_Cake_1x1.jpg',
    text: 'Rich cassava cake under a caramelized custard-cheese top, sliced.',
  },
  // 9 Drinks, Stations & Add-Ons
  {
    cat: 9,
    name: 'House-Brewed Red Iced Tea Dispenser',
    price: 750,
    notice: 0,
    large: false,
    groups: ['Iced tea sweetness'],
    photo: 'Cat09_01_Red_Iced_Tea_1x1.jpg',
    text: '2-gallon dispenser for 25 pax. Chilled red iced tea with lemon and calamansi. Cups and ice included.',
  },
  {
    cat: 9,
    name: "Sago't Gulaman Classic Dispenser",
    price: 850,
    notice: 0,
    large: false,
    groups: [],
    photo: 'Cat09_02_Sagot_Gulaman_1x1.jpg',
    text: '2-gallon dispenser for 25 pax. Brown sugar syrup with sago pearls, gulaman and pandan. Cups and ice included.',
  },
  {
    cat: 9,
    name: 'Fresh Calamansi Juice Dispenser',
    price: 900,
    notice: 0,
    large: false,
    groups: [],
    photo: 'Cat09_03_Calamansi_Juice_1x1.jpg',
    text: '2-gallon dispenser for 25 pax. Chilled calamansi juice with fresh slices. Cups and ice included.',
  },
  {
    cat: 9,
    name: 'Roasted Pork Belly Carving Station',
    price: 10500,
    notice: 5,
    large: false,
    groups: [],
    limit: 2,
    photo: 'Cat09_04_Roasted_Pork_Belly_Carving_Station_1x1.jpg',
    text: 'Station for 50 pax. Whole crispy pork belly roll under a heat lamp, carved by our chef, with liver sauce and spiced vinegar.',
  },
  {
    cat: 9,
    name: 'Mobile Halo-Halo Dessert Bar',
    price: 6500,
    notice: 3,
    large: false,
    groups: [],
    limit: 2,
    photo: 'Cat09_05_Mobile_Halo_Halo_Bar_1x1.jpg',
    text: 'Station for 50 pax. Ice shaver with a full Pinoy toppings bar, ube halaya, leche flan, ube ice cream and milk.',
  },
  {
    cat: 9,
    name: 'Extra Chafing Dish Warmer Set (Rental)',
    price: 350,
    notice: 1,
    large: false,
    groups: [],
    photo: 'Cat09_06_Extra_Chafing_Warmer_1x1.jpg',
    text: 'Price per unit. Roll-top stainless chafing warmer with 2 fuel gel burners. Returned after the event.',
  },
  {
    cat: 9,
    name: 'Additional Waitstaff / Food Attendant',
    price: 1200,
    notice: 3,
    large: false,
    groups: [],
    photo: 'Cat09_07_Additional_Waitstaff_1x1.jpg',
    text: 'Price per attendant for a 4-hour shift. Uniformed server for setup, tray refilling and guest service.',
  },
];

/** 3 banners (the app holds 3): photo, title, words, and what it opens (category number or item name). */
export const BANNERS: readonly {
  photo: string;
  alt: string;
  title: string;
  description: string;
  link: { kind: 'category'; cat: number } | { kind: 'item'; name: string };
}[] = [
  {
    photo: 'C1_Slide1_Brand_Flagship_16x9.jpg',
    alt: 'A Filipino fiesta buffet with trays of food',
    title: 'Fiesta-ready catering',
    description: 'Trays, packed meals and full-service events.',
    link: { kind: 'item', name: 'Classic Pinoy Fiesta Buffet' },
  },
  {
    photo: 'C2_Slide2_Party_Trays_Bilaos_16x9.jpg',
    alt: 'Party trays and bilaos on a table',
    title: 'Party trays & bilaos',
    description: 'Good for 10 to 25 pax. Some trays are ready the same day.',
    link: { kind: 'category', cat: 3 },
  },
  {
    photo: 'C4_Slide4_Full_Service_Events_16x9.jpg',
    alt: 'A buffet set up for an event',
    title: 'Full-service events',
    description: 'Buffets, live stations and styling. 50% down locks your date.',
    link: { kind: 'category', cat: 1 },
  },
];

/** The stamp card prize: a free tray after 5 stamps, one stamp per order of ₱1,000 or more. */
export const CARD = {
  stampsNeeded: 5,
  minOrderTotal: 1000,
  prizeItem: 'Classic Pancit Canton-Bihon Mix',
  title: 'Free pancit tray',
  description: 'A free Classic Pancit Canton-Bihon tray (Medium) on your 6th order.',
} as const;

export const NEWS = {
  title: 'Holiday handaan slots are filling up',
  body: 'Book your New Year and January party trays now. A 50% downpayment locks your date.',
  item: 'Intimate House Handaan (20 Pax Set)',
} as const;
