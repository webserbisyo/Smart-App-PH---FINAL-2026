// Smart App PH's own Terms and Privacy notice for shop owners (T165). Its own file, so shop pages never carry
// these words. Temporary text until a lawyer reviews it; the operator is named only as the brand (decision
// T165). Change PLATFORM_TERMS_VERSION with the text: sign-up saves it with each new owner.

import { PLAN_TRIAL_DAYS } from './rules/settings.js';

export const PLATFORM_TERMS_VERSION = '2026-12';
// Shown as "Last updated" (Manila date) on both pages.
export const PLATFORM_LEGAL_UPDATED_AT = '2026-12-14T09:00:00+08:00';
export const PLATFORM_TERMS_PATH = '/terms';
export const PLATFORM_PRIVACY_PATH = '/privacy';
export const PLATFORM_CONTACT_EMAIL = 'webserbisyo@gmail.com';

/** One part of a legal page: a title, then paragraphs, then bullets. */
export interface LegalSection {
  id: string;
  title: string;
  body?: readonly string[];
  items?: readonly string[];
}

export interface LegalPageWords {
  title: string;
  metaDescription: string;
  intro: string;
  filipinoTitle: string;
  filipino: readonly string[];
  sections: readonly LegalSection[];
}

const brand = 'Smart App PH by Webserbisyo';

/**
 * The Terms with the free trial days from Super Admin › Setup (T261): the page reads them, so a change there
 * reaches the Terms.
 */
export function termsWords(trialDays: number): LegalPageWords {
  return {
    title: 'Terms of service',
    metaDescription:
      'The rules for shops that use Smart App PH: plans, payments, your data and ours.',
    intro: `The rules for using ${brand} as a shop owner. Plain words, about 3 minutes to read.`,
    filipinoTitle: 'Sa madaling salita',
    filipino: [
      `Libre ang unang ${trialDays} araw. Pagkatapos, ₱399 kada buwan o ₱1,995 para sa 6 na buwan.`,
      'Ikaw ang nagbabayad sa GCash o Maya. Walang automatic na singil.',
      'Walang refund, kaya subukan muna nang libre bago magbayad.',
      'Sa iyo ang menu, presyo at mga customer mo. Ikaw ang sagot sa mga ito.',
    ],
    sections: [
      {
        id: 'who',
        title: 'Who we are',
        body: [
          `${brand} ("we") runs this ordering app and dashboard. "You" means the shop owner who signs up, and anyone you let use your account.`,
        ],
      },
      {
        id: 'service',
        title: 'What you get',
        body: [
          'Your own ordering link and installable app for customers, a dashboard for orders, menu, members and the stamp card, and the messages and alerts that go with them. What each plan includes is shown in Settings › Plan.',
        ],
      },
      {
        id: 'plans',
        title: 'Free trial, price and payment',
        items: [
          `Every new shop gets a ${trialDays}-day free trial once we approve it to go live.`,
          'After the trial, Starter costs ₱399 a month, or ₱1,995 for 6 months.',
          'You pay by GCash or Maya and send us the receipt in Settings › Plan. Nothing is charged automatically.',
          'Your plan runs from the day it is paid until the date shown in Settings › Plan.',
          'If a payment is late, your shop keeps working for 7 more days. After that it pauses: customers can still see it but cannot order until you pay.',
          'We will tell you at least 30 days before we change a price. The new price starts at your next payment.',
        ],
      },
      {
        id: 'refunds',
        title: 'Refunds',
        body: [
          `Payments are not refunded, because every shop can try everything free for ${trialDays} days first. In special cases we may give a refund at our choice.`,
        ],
      },
      {
        id: 'yours',
        title: 'Your shop, your responsibility',
        items: [
          'Your menu, prices, photos, promos and shop details are yours. You must have the right to use them.',
          'You are responsible for your products, food safety, permits, receipts and taxes.',
          'Your customers order from you, not from us. You handle their orders, payments, refunds and complaints.',
          'You keep your customers’ details safe and use them only as your shop’s privacy notice says.',
          'Keep your password and login codes to yourself. Tell us right away if someone else got in.',
        ],
      },
      {
        id: 'fair',
        title: 'Fair use',
        items: [
          'No illegal, fake or harmful products, and nothing that breaks the law of the Philippines.',
          'No spam to customers who did not ask for it.',
          'No attempts to break, overload or copy the app, or to read other shops’ data.',
        ],
        body: [
          'If a shop breaks these rules we may pause or close it. Where we can, we will tell you first and give you a chance to fix it.',
        ],
      },
      {
        id: 'service-level',
        title: 'How the app runs',
        body: [
          'We work hard to keep the app running, but we cannot promise it will never be slow or down. We fix problems as fast as we can and tell you when something big happens.',
          'We may improve or change features. We will not remove something your plan includes without telling you first.',
        ],
      },
      {
        id: 'liability',
        title: 'Limits',
        body: [
          'As far as the law allows, we are not responsible for lost sales or profits. Our total responsibility to you is never more than what you paid us in the last 3 months.',
        ],
      },
      {
        id: 'ending',
        title: 'Closing your account',
        body: [
          'You can stop at any time: just do not renew, or email us to close your shop. We may close a shop that breaks these terms or stays unpaid for a long time.',
          'After closing, your shop link stops working. Ask us within 30 days if you want a copy of your orders and members.',
        ],
      },
      {
        id: 'law',
        title: 'Law and changes',
        body: [
          'These terms follow the law of the Philippines. If we change them, we will post the new version here and tell you by email. Using the app after that means you accept them.',
        ],
      },
      {
        id: 'contact',
        title: 'Contact us',
        body: ['Email us about anything on this page.'],
      },
    ],
  };
}

export const legalWords = {
  brand,
  contents: 'On this page',
  temporary:
    'This is our first version. A lawyer will review it, and we will tell you by email before any big change.',
  lastUpdated: (date: string) => `Last updated ${date}`,
  contactLabel: 'Email us',
  otherTerms: 'Terms of service',
  otherPrivacy: 'Privacy notice',
  home: 'Back to Smart App PH',

  terms: termsWords(PLAN_TRIAL_DAYS),

  privacy: {
    title: 'Privacy notice',
    metaDescription:
      'What Smart App PH collects from shop owners, why, where it is kept and your rights under RA 10173.',
    intro: `How ${brand} uses the details of shop owners and people who visit our sign-up page. About 3 minutes to read.`,
    filipinoTitle: 'Sa madaling salita',
    filipino: [
      'Ginagamit namin ang pangalan, email at numero mo para patakbuhin ang shop mo at sagutin ka.',
      'Hindi namin ibinebenta ang impormasyon mo.',
      'May hashed na email at numero na ipinapadala sa Meta para sukatin ang aming ads.',
      'Para makita, itama o burahin ang info mo, mag-email lang sa amin.',
    ],
    sections: [
      {
        id: 'who',
        title: 'Who we are',
        body: [
          `${brand} collects the details below and decides how they are used. Each shop decides how its own customers’ details are used; see that shop’s own privacy notice.`,
        ],
      },
      {
        id: 'collect',
        title: 'What we collect',
        items: [
          'Your name, email, mobile number and password (stored scrambled, never readable).',
          'Your shop details: name, address, hours, menu, photos and settings.',
          'Plan payments: amount, date, reference number and the receipt photo you send.',
          'How you use the dashboard: logins, devices that get order alerts, and error reports.',
          'On our sign-up page: which ad or link brought you, and Meta’s cookie for our ads.',
        ],
      },
      {
        id: 'why',
        title: 'Why we use it',
        items: [
          'To create and run your shop and your login.',
          'To check your plan payments and send receipts and reminders.',
          'To answer you and help when something goes wrong.',
          'To keep the app safe and find bugs.',
          'To see which of our ads bring new shops.',
        ],
        body: ['We never sell your details.'],
      },
      {
        id: 'meta',
        title: 'Our ads and Meta',
        body: [
          'When you sign up, start a trial or pay a plan, we tell Meta (Facebook) so we can measure our ads. We send your email, phone number and a shop number only after scrambling them (hashing), plus your browser and IP address. Meta uses this to match our ads; it does not get your shop’s customers.',
        ],
      },
      {
        id: 'where',
        title: 'Where it is kept',
        items: [
          'Database and photos: Supabase, in Singapore.',
          'App server: Railway, in Singapore.',
          'Web pages: Vercel.',
          'Emails: Resend.',
        ],
        body: ['These companies keep the data for us only, under their own security rules.'],
      },
      {
        id: 'keep',
        title: 'How long we keep it',
        items: [
          'Your account and shop: while your shop is open. After it closes, we delete them when you ask.',
          'Plan payments and receipts: as long as the law asks us to keep business records.',
          'Error reports and logs: up to 30 days.',
        ],
      },
      {
        id: 'rights',
        title: 'Your rights',
        body: [
          'Under the Data Privacy Act of 2012 (RA 10173) you can ask to see, correct or delete your details, ask how they are used, or object to it. You can also complain to the National Privacy Commission. Email us first and we will answer within 15 days.',
        ],
      },
      {
        id: 'contact',
        title: 'Contact us',
        body: ['Email us about anything on this page.'],
      },
    ],
  } satisfies LegalPageWords,
} as const;
