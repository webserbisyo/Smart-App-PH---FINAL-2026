// Big-money questions ring on a manager's own phone (T246).
export const ringWords = {
  // On Home, only while this phone is quiet.
  card: 'Hear it when a cashier needs a yes',
  cardLine: 'This phone rings, also with the screen off.',
  set: 'Set up',
  menuOn: 'This phone rings for a yes',
  menuOff: 'Ring this phone for a yes',
  title: 'Ring this phone',
  line: 'When a cashier needs your yes for big money, this phone shows a notice. You still type your PIN before you answer.',
  allow: 'Your phone asks first. Choose Allow.',
  turnOn: 'Turn on',
  turningOn: 'Turning on',
  on: 'This phone rings',
  onLine: 'When you leave or change jobs, it stops by itself.',
  turnOff: 'Turn off',
  test: 'Send a test',
  turnedOn: 'This phone rings now',
  turnedOff: 'This phone is quiet now',
  failed: 'That did not work. Try again.',
  unsupported: 'This browser can’t ring. Open Smart App in Chrome or Safari.',
  sampleTitle: 'Test from Smart App',
  sampleBody: 'This is how a question from a cashier shows.',
  // iPhone: the app on the Home Screen has its own login, so it needs a link of its own.
  iphone: {
    title: 'iPhone only rings from the app on your Home Screen',
    first: 'First, add Smart App',
    then: 'Then log in there',
    thenLine:
      'Ask the owner for a new team code. Open Smart App from your Home Screen, tap Team and type it.',
  },
} as const;
