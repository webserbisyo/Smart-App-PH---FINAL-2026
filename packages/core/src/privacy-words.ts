// The shop's privacy notice for its customers (T14, decision N37): one per shop, a plain-words draft. Its own file, so
// only that page carries the text (T240, JS budget).
export const privacyWords = {
  title: 'Privacy notice',
  metaTitle: (shop: string) => `Privacy notice · ${shop}`,
  intro: (shop: string) =>
    `How ${shop} uses the details you give when you order or join. It takes about a minute to read.`,
  filipinoTitle: 'Sa madaling salita',
  filipino: [
    'Ginagamit lang namin ang pangalan, numero at address mo para sa order mo.',
    'Hindi namin ibinebenta ang impormasyon mo, at walang ads tracker dito.',
    'Ang basket, favourites at mga resibo mo ay nasa phone mo lang.',
    'Para makita, itama o burahin ang info mo, i-message lang ang shop.',
  ],
  contents: 'On this page',
  who: {
    title: 'Who we are',
    body: (shop: string) =>
      `${shop} collects your details and decides how they are used. This app is run for ${shop} by Smart App PH.`,
    address: (address: string) => `Address: ${address}`,
  },
  collect: {
    title: 'What we collect',
    items: [
      'Your name and mobile number.',
      'Your email, if you give it at checkout or join as a member (it is how you sign in).',
      'Your delivery address, landmark and map pin, for delivery orders.',
      'What you ordered, when, how you paid and your rating.',
      'Photos of your payment proof, if you pay by transfer.',
      'Your stamps or points and prizes, if you are a member.',
      'The name and number on your senior or PWD card, if you get that discount.',
    ],
  },
  why: {
    title: 'Why we use it',
    items: [
      'To make your order and get it to you.',
      'To check your payment.',
      'To tell you when your order changes, by app notice or Messenger.',
      'To keep your rewards and prizes.',
    ],
    never: 'We never sell your details, and this app has no ads trackers.',
  },
  phone: {
    title: 'What stays on your phone',
    body: 'Your basket, favourites, checkout details and saved receipts stay on this phone only. Clearing this site’s data in your browser removes them.',
  },
  keep: {
    title: 'How long we keep it',
    items: [
      'Orders are kept as the shop’s sales records.',
      'Payment proof photos are deleted after your order ends.',
      'Senior and PWD card numbers stay with the order, because the law asks the shop to keep them.',
      'Member details and rewards are kept until you ask the shop to delete them.',
    ],
  },
  sees: {
    title: 'Who sees it',
    body: (shop: string) =>
      `Only ${shop}. Smart App PH sees it only to run the app for them. For delivery, the rider the shop books gets your name, number and address.`,
  },
  rights: {
    title: 'Your rights',
    body: (shop: string) =>
      `Under the Data Privacy Act of 2012 (RA 10173) you can ask to see, correct or delete your details, or to stop being contacted. Ask ${shop} using the contact below.`,
  },
  contact: {
    title: 'Contact',
    call: 'Call the shop',
    message: 'Message on Messenger',
    none: 'Ask at the counter, or reply in your order’s Messenger chat.',
  },
  lastUpdated: (date: string) => `Last updated ${date}`,
  // Licences of the member faces (decision T80): Toon Head, Big Smile and Adventurer need credit (CC BY
  // 4.0); Thumbs is CC0.
  faceCredits:
    'Member faces from DiceBear: Toon Head by Johan Melin, Big Smile by Ashley Seo and Adventurer by Lisa Wischofsky (CC BY 4.0), Thumbs by DiceBear (CC0).',
  faceLicence: 'CC BY 4.0 licence',
  back: 'Back to the shop',
};
