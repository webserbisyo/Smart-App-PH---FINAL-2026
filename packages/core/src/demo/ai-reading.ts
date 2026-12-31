import type { AiReading } from '../schemas/ai-setup.js';
import type { ShopKind } from '../schemas/demo-shop.js';
import { WEEKDAYS } from '../schemas/enums.js';

// What the reader "finds" on sample data (T254): one food paper and one clothes sheet, each with the awkward things
// a real one has: a price that can't be read, a size that changes the price, an item the shop already sells.
const FOOD: AiReading = {
  categories: [
    { name: 'Rice meals', icon: 'rice' },
    { name: 'Wings', icon: 'chicken' },
    { name: 'Milk tea', icon: 'milk_tea' },
    { name: 'Snacks', icon: 'fries' },
  ],
  items: [
    item('f1', 'Tapsilog', 'Rice meals', 9900, 'bacon', 'Beef tapa, garlic rice and egg'),
    item('f2', 'Longsilog', 'Rice meals', 8900, 'hotdog', 'Sweet longganisa, garlic rice and egg'),
    {
      ...item(
        'f3',
        'Bangsilog',
        'Rice meals',
        null,
        'fish',
        'Boneless bangus, garlic rice and egg',
      ),
      ask: 'The price is covered by a shadow. Is it ₱109 or ₱169?',
    },
    item('f4', 'Porksilog', 'Rice meals', 9900, 'meat', null),
    {
      ...item(
        'f5',
        'Garlic Parmesan Wings',
        'Wings',
        17900,
        'chicken',
        'Crispy wings, garlic and cheese',
      ),
      choices: [
        {
          name: 'Pieces',
          values: [
            { name: '6 pcs', priceDelta: 0 },
            { name: '12 pcs', priceDelta: 16000 },
            { name: '24 pcs', priceDelta: 46000 },
          ],
        },
      ],
      addOns: ['Extra dips'],
    },
    {
      ...item('f6', 'Buffalo Wings', 'Wings', 17900, 'chicken', 'Hot and tangy'),
      choices: [
        {
          name: 'Pieces',
          values: [
            { name: '6 pcs', priceDelta: 0 },
            { name: '12 pcs', priceDelta: 16000 },
          ],
        },
      ],
      addOns: ['Extra dips'],
    },
    {
      ...item('f7', 'Wintermelon Milk Tea', 'Milk tea', 7900, 'milk_tea', null),
      choices: [
        {
          name: 'Size',
          values: [
            { name: '16 oz', priceDelta: 0 },
            { name: '22 oz', priceDelta: 2000 },
          ],
        },
        {
          name: 'Sugar',
          values: [
            { name: '100%', priceDelta: 0 },
            { name: '50%', priceDelta: 0 },
            { name: '0%', priceDelta: 0 },
          ],
        },
      ],
      addOns: ['Sinkers'],
    },
    {
      ...item('f8', 'Okinawa Milk Tea', 'Milk tea', 8900, 'milk_tea', 'Roasted brown sugar'),
      choices: [
        {
          name: 'Size',
          values: [
            { name: '16 oz', priceDelta: 0 },
            { name: '22 oz', priceDelta: 2000 },
          ],
        },
      ],
      addOns: ['Sinkers'],
      ask: 'Is Okinawa ₱89 for 16 oz? The number is small.',
    },
    item('f9', 'Cheesy Fries', 'Snacks', 8900, 'fries', 'With cheese sauce'),
    item('f10', 'Classic Smash', 'Snacks', 15900, 'burger', null),
    item('f11', 'Lumpiang Shanghai', 'Snacks', 9900, 'burrito', '8 pieces with sweet chili'),
  ],
  addOns: [
    {
      name: 'Extra dips',
      min: 0,
      max: 3,
      options: [
        { name: 'Garlic mayo', priceDelta: 1500 },
        { name: 'Cheese', priceDelta: 2000 },
        { name: 'Honey mustard', priceDelta: 1500 },
      ],
    },
    {
      name: 'Sinkers',
      min: 0,
      max: 2,
      options: [
        { name: 'Pearls', priceDelta: 1000 },
        { name: 'Nata', priceDelta: 1000 },
        { name: 'Cream cheese', priceDelta: 2500 },
      ],
    },
  ],
  shop: {
    phone: '09171234567',
    messenger: 'samplekusina',
    facebook: 'https://www.facebook.com/samplekusina',
    address: '12 Mabini Street, beside the public market',
    city: 'Marikina',
    pickupNote: 'Pick up at the side window.',
  },
  hours: [1, 2, 3, 4, 5, 6].map((day) => ({ day: weekday(day), open: '10:00', close: '21:00' })),
  delivery: {
    areas: [
      { name: 'Marikina Heights', fee: 4900, etaText: '20 to 30 min' },
      { name: 'Concepcion Uno', fee: 5900, etaText: '30 to 40 min' },
      { name: 'Antipolo (near)', fee: 9900, etaText: '45 to 60 min' },
    ],
    freeDeliveryFrom: 99900,
  },
  look: {
    tagline: 'Lutong bahay, hot and fast',
    about:
      'We started in our own kitchen in 2021 with three silog meals. Today we still cook every order fresh, with our own marinade and garlic rice.',
    announcement: 'Free delivery for ₱999 and up.',
    banners: [
      { title: 'Silog all day', description: 'Garlic rice and egg with every meal.', photo: null },
      { title: 'Wings for sharing', description: '24 pieces, two flavors.', photo: null },
    ],
  },
  sawPayment: true,
};

const RETAIL: AiReading = {
  categories: [
    { name: 'Tops', icon: 'tshirt' },
    { name: 'Bags', icon: 'backpack' },
  ],
  items: [
    {
      ...item('r1', 'Linen Button Down', 'Tops', 59900, 'tshirt', 'Light linen, relaxed fit'),
      choices: [
        {
          name: 'Size',
          values: [
            { name: 'S', priceDelta: 0 },
            { name: 'M', priceDelta: 0 },
            { name: 'L', priceDelta: 0 },
            { name: 'XL', priceDelta: 5000 },
          ],
        },
        {
          name: 'Color',
          values: [
            { name: 'White', priceDelta: 0 },
            { name: 'Sage', priceDelta: 0 },
          ],
        },
      ],
    },
    {
      ...item('r2', 'Ribbed Tank', 'Tops', 29900, 'tshirt', null),
      choices: [
        {
          name: 'Size',
          values: [
            { name: 'S', priceDelta: 0 },
            { name: 'M', priceDelta: 0 },
            { name: 'L', priceDelta: 0 },
          ],
        },
      ],
      addOns: ['Gift wrap'],
    },
    {
      ...item('r3', 'Canvas Tote', 'Bags', null, 'backpack', 'Thick canvas, inside pocket'),
      ask: 'No price beside the tote. How much is it?',
    },
    item('r4', 'Mini Crossbody', 'Bags', 44900, 'purse', null),
  ],
  addOns: [
    { name: 'Gift wrap', min: 0, max: 1, options: [{ name: 'Gift wrap', priceDelta: 5000 }] },
  ],
  shop: {
    phone: '09181234567',
    messenger: null,
    facebook: null,
    address: '2F Sample Arcade, Katipunan Avenue',
    city: 'Quezon City',
    pickupNote: null,
  },
  hours: [1, 2, 3, 4, 5, 6, 0].map((day) => ({ day: weekday(day), open: '10:00', close: '20:00' })),
  delivery: null,
  look: {
    tagline: 'Easy pieces for warm days',
    about: 'Small-batch clothes sewn in Quezon City.',
    announcement: null,
    banners: [{ title: 'New linen', description: 'Cut for our heat.', photo: null }],
  },
  sawPayment: false,
};

export const sampleReading = (kind: ShopKind): AiReading => (kind === 'food' ? FOOD : RETAIL);

function item(
  id: string,
  name: string,
  category: string,
  price: number | null,
  icon: AiReading['items'][number]['icon'],
  description: string | null,
): AiReading['items'][number] {
  return {
    id,
    name,
    category,
    price,
    icon,
    description,
    choices: [],
    addOns: [],
    photo: null,
    ask: null,
  };
}

function weekday(day: number) {
  return WEEKDAYS.find((d) => d === day) ?? WEEKDAYS[0];
}
