import type { ShopPack } from '../../schemas/shop-pack.js';
import { DEFAULT_OPENING } from '../../schemas/storefront.js';
import { ALL_SECTIONS_ON, category, days, group, makeItems, peso, templates } from './build.js';

const P = 'lr';

const categories = [
  category(P, 'bread', 'Pandesal and Bread', 'bread', 0),
  category(P, 'pastries', 'Ensaymada and Pastries', 'pastry', 1),
  category(P, 'cakes', 'Cakes', 'cake', 2),
  category(P, 'pasalubong', 'Pasalubong', 'pasalubong', 3),
  category(P, 'drinks', 'Drinks', 'coffee', 4),
];

const optionGroups = [
  group(P, 'cake', 'Cake extras', 0, 3, [
    { name: '"Happy Birthday" topper', price: 30 },
    { name: 'Candles', price: 20 },
    { name: 'Write a short greeting in the note' },
  ]),
  group(P, 'wrap', 'Pasalubong wrap', 0, 1, [{ name: 'Banana-leaf and twine wrap', price: 20 }]),
];

const variantTemplates = templates(P, 'food', {
  extra: [
    { key: 'pack', name: 'Pack', options: ['1 pc', '10 pcs', '20 pcs'] },
    { key: 'cake-size', name: 'Size', options: ['6"', '8"'] },
  ],
});

const items = makeItems('lola-remy', P, [
  {
    key: 'classic-pandesal',
    category: 'bread',
    name: 'Classic Pandesal',
    description: 'Baked twice a day, at 5 AM and 3 PM.',
    axes: [
      {
        name: 'Pack',
        template: 'pack',
        values: ['1 pc', { name: '10 pcs', price: 45 }, { name: '20 pcs', price: 90 }],
      },
    ],
    price: 5,
    pairs: ['brewed-coffee', 'tsokolate'],
    photos: ['classic-pandesal'],
    featured: true,
  },
  {
    key: 'ube-cheese-pandesal',
    category: 'bread',
    name: 'Ube Cheese Pandesal',
    axes: [
      {
        name: 'Pack',
        template: 'pack',
        values: ['1 pc', { name: '10 pcs', price: 125 }],
      },
    ],
    price: 15,
    pairs: ['brewed-coffee'],
    photos: ['ube-cheese-pandesal'],
    featured: true,
  },
  {
    key: 'spanish-bread',
    category: 'bread',
    name: 'Spanish Bread',
    price: 10,
    photos: ['spanish-bread'],
  },
  {
    key: 'pan-de-coco',
    category: 'bread',
    name: 'Pan de Coco',
    price: 12,
    photos: ['pan-de-coco'],
  },
  { key: 'monay', category: 'bread', name: 'Monay', price: 10, photos: ['monay'] },
  {
    key: 'kababayan',
    category: 'bread',
    name: 'Kababayan',
    price: 12,
    photos: ['kababayan'],
    isNew: true,
  },
  {
    key: 'classic-ensaymada',
    category: 'pastries',
    name: 'Classic Ensaymada',
    price: 35,
    pairs: ['tsokolate'],
    photos: ['classic-ensaymada'],
  },
  {
    key: 'ube-ensaymada',
    category: 'pastries',
    name: 'Ube Ensaymada',
    price: 45,
    photos: ['ube-ensaymada'],
    // The "Sold out today" item of this shop.
    availability: () => 'sold_out_today',
  },
  {
    key: 'cheese-roll',
    category: 'pastries',
    name: 'Cheese Roll',
    price: 25,
    photos: ['cheese-roll'],
  },
  {
    key: 'hopia-ube',
    category: 'pastries',
    name: 'Hopia Ube (6)',
    price: 90,
    photos: ['hopia-ube'],
  },
  {
    key: 'chocolate-moist-cake',
    category: 'cakes',
    name: 'Chocolate Moist Cake',
    axes: [
      {
        name: 'Size',
        template: 'cake-size',
        values: ['6"', { name: '8"', price: 200 }],
      },
    ],
    price: 450,
    groups: ['cake'],
    photos: ['chocolate-moist-cake'],
    noticeDays: 2,
    dailyLimit: 6,
  },
  {
    key: 'ube-macapuno-cake',
    category: 'cakes',
    name: 'Ube Macapuno Cake',
    axes: [
      {
        name: 'Size',
        template: 'cake-size',
        values: ['6"', { name: '8"', price: 230 }],
      },
    ],
    price: 520,
    groups: ['cake'],
    photos: ['ube-macapuno-cake'],
    featured: true,
    noticeDays: 2,
    dailyLimit: 6,
  },
  { key: 'mamon', category: 'cakes', name: 'Mamon (box of 6)', price: 180, photos: ['mamon'] },
  {
    key: 'ensaymada-malolos-box',
    category: 'pasalubong',
    name: 'Ensaymada Malolos (box of 6)',
    price: 360,
    groups: ['wrap'],
    photos: ['ensaymada-malolos-box'],
    featured: true,
  },
  {
    key: 'inipit',
    category: 'pasalubong',
    name: 'Inipit (box of 10)',
    price: 180,
    groups: ['wrap'],
    photos: ['inipit'],
  },
  {
    key: 'pasalubong-box',
    category: 'pasalubong',
    name: "Lola's Pasalubong Box",
    description: 'Ensaymada, inipit, hopia and mamon.',
    price: 499,
    groups: ['wrap'],
    photos: ['pasalubong-box'],
    isNew: true,
  },
  {
    key: 'brewed-coffee',
    category: 'drinks',
    name: 'Brewed Coffee',
    price: 40,
    photos: ['brewed-coffee'],
  },
  {
    key: 'sagot-gulaman',
    category: 'drinks',
    name: "Sago't Gulaman",
    price: 35,
    photos: ['sagot-gulaman'],
  },
  {
    key: 'tsokolate',
    category: 'drinks',
    name: 'Tsokolate',
    price: 45,
    photos: ['tsokolate'],
    isNew: true,
  },
]);

export const LOLA_REMY_PACK: ShopPack = {
  storefront: {
    slug: 'lola-remy',
    info: {
      name: 'Panaderya ni Lola Remy',
      tagline: 'Mainit na pandesal since 1987.',
      about:
        "A family bakeshop in Malolos baking pandesal twice a day (5 AM and 3 PM), Ensaymada Malolos and Bulacan pasalubong from Lola Remy's recipes, now run by her apo.",
      kind: 'food',
      isDemo: true,
      isTest: false,
      logo: 'demo:lola-remy/brand/logo',
      contact: {
        phone: '0906 318 6605',
        messengerUsername: 'lolaremy.sample',
        facebookUrl: 'https://www.facebook.com/lolaremy.sample',
        googleReviewUrl: 'https://g.page/r/lolaremy-sample/review',
        address: '214 Paseo del Congreso, City of Malolos, Bulacan 3000',
        showAddress: true,
        pin: { lat: 14.847, lng: 120.812 },
        pickupNote: "5 minutes' walk from Barasoain Church.",
      },
    },
    look: {
      brandColor: '#C27C2C',
      surface: 'light',
      pageColor: '#FFF1C9',
      cardColor: null,
      logoShape: 'circle',
      logoBackground: 'soft',
      fontPair: 'bakery',
      banners: [
        {
          ref: 'demo:lola-remy/banners/banner-1',
          alt: 'Hot pandesal on a bilao at 5 AM',
          title: 'Hot pandesal from 5 AM',
          description: 'Fresh from the oven every morning.',
          link: { kind: 'category', targetId: 'lr-c-bread' },
        },
        {
          ref: 'demo:lola-remy/banners/banner-2',
          alt: 'Ensaymada Malolos in a pasalubong box',
          title: 'Ensaymada Malolos box',
          description: 'The pasalubong everyone asks about.',
          link: { kind: 'item', targetId: 'lr-ensaymada-malolos-box' },
        },
        { ref: 'demo:lola-remy/banners/banner-3', alt: 'Ube macapuno cake' },
      ],
      bannerSeconds: 5,
      cover: { ref: 'demo:lola-remy/banners/banner-1', y: 50 },
      announcement: {
        text: 'Fresh pandesal at 5 AM and 3 PM. Order the night before and pick up hot.',
        tone: 'info',
        endsAt: null,
      },
      sections: { ...ALL_SECTIONS_ON, membersCount: false },
      opening: { ...DEFAULT_OPENING, motion: 'pulse', appName: 'Lola Remy', showTagline: true },
    },
    // Opens 5 AM: the closed-shop scheduling demo.
    // A bakery with a lunch break, and a half day on Sunday (decision R26 demo hours).
    hours: [
      ...days([1, 2, 3, 4, 5, 6], '05:00', '12:00'),
      ...days([1, 2, 3, 4, 5, 6], '14:00', '20:00'),
      ...days([0], '05:00', '12:00'),
    ],
    closures: [],
    pause: { busyUntil: null, paused: false },
    orderTypes: ['walk_in', 'pickup', 'delivery'],
    prepMinutes: 20,
    takeOrdersWhileClosed: true,
    daysAhead: 14,
    slotMinutes: 60,
    ordersPerSlot: 4,
    payments: [
      {
        id: 'lr-pay-cash',
        method: 'cash',
        bank: null,
        accountName: null,
        accountNumber: null,
        qr: null,
        sample: true,
      },
      {
        id: 'lr-pay-cod',
        method: 'cod',
        bank: null,
        accountName: null,
        accountNumber: null,
        qr: null,
        sample: true,
      },
      {
        id: 'lr-pay-gcash',
        method: 'gcash',
        bank: null,
        accountName: 'Carla B.',
        accountNumber: '0906 000 0001',
        qr: 'demo:lola-remy/brand/qr',
        sample: true,
      },
      {
        id: 'lr-pay-qr_ph',
        method: 'qr_ph',
        bank: null,
        accountName: 'Panaderya ni Lola Remy (Sample)',
        accountNumber: '0918 000 0003',
        qr: 'demo:lola-remy/brand/qr',
        sample: true,
      },
    ],
    codMaxTotal: null,
    // Cakes booked ahead: half now, the rest at pickup or delivery (T195).
    downpayment: { kind: 'percent', value: 50 },
    delivery: {
      distance: [{ fromKm: 0, toKm: 3, fee: peso(40), etaText: '30 to 45 min', minOrder: 0 }],
      zones: [
        { id: 'lr-z-malolos', name: 'Malolos proper', fee: peso(50), etaText: '45 to 60 min' },
        { id: 'lr-z-nearby', name: 'Nearby barangays', fee: peso(80), etaText: '1 to 1.5 hours' },
      ],
      freeDeliveryFrom: null,
    },
    stampCard: {
      status: 'on',
      rule: {
        minOrderTotal: peso(150),
        stampsNeeded: 10,
        welcomeStamps: 1,
        maxEarned: 1,
        period: 'day',
      },
      reward: {
        kind: 'free_item',
        amount: null,
        itemId: 'lr-ube-cheese-pandesal',
        variantId: 'lr-ube-cheese-pandesal--10-pcs',
        title: 'Free Ube Cheese Pandesal (10 pcs)',
        description: '10 stamps get you a free pack of 10. 1 stamp per order of ₱150 or more.',
        image: 'demo:lola-remy/items/ube-cheese-pandesal',
        quantityTotal: null,
        quantityLeft: null,
        onePerCustomer: false,
      },
    },
    membersCount: 503,
    vouchers: false,
  },
  catalog: { categories, items, optionGroups, variantTemplates },
};
