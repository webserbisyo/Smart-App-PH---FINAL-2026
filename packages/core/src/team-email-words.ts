// The email with someone's login link (T244). Only the API sends it. The PIN is never in it.
export const teamEmailWords = {
  subject: (shop: string) => `Your login for ${shop}`,
  hello: (name: string) => `Hi ${name}!`,
  line: (shop: string) => `This is your login for ${shop}. Open it on your own phone.`,
  open: 'Open my login',
  pin: (shop: string) =>
    `Then type your PIN. ${shop} gives it to you in person, so nobody else can log in with this email.`,
  until: (until: string) => `It works until ${until}, or until you log in.`,
  why: (shop: string) => `You don’t work at ${shop}? Then someone typed the wrong email. Leave it.`,
};
