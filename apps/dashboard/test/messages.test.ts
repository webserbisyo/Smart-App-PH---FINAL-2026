import { describe, expect, it, vi } from 'vitest';
import { ChatSummarySchema, messagesWords, type ChatSummary } from '@smartapp/core';

vi.mock('../src/app/env.js', () => ({
  env: {
    VITE_API_URL: 'http://localhost:4000',
    VITE_STOREFRONT_URL: 'http://localhost:3000',
    VITE_SHOW_KIT: 'false',
  },
}));

const { whenAnyDay } = await import('../src/app/orders/calendar-days.js');
const { nextWaitingChat } = await import('../src/app/orders/order-chat.js');
const { MessagesSearchSchema } = await import('../src/features/messages/search.js');

function chat(orderId: string, waitingSince: string | null): ChatSummary {
  return ChatSummarySchema.parse({
    key: orderId,
    orderId,
    orderNo: 1,
    status: 'placed',
    customerName: 'Grace Lim',
    customerPhone: null,
    isMember: false,
    isFirstOrder: true,
    memberStamps: null,
    last: {
      id: 'm1',
      kind: 'proof',
      at: '2026-12-23T02:00:00.000Z',
      status: null,
      proof: null,
      text: null,
    },
    waitingSince,
    unseen: 0,
    photosUsed: 1,
    lock: 'photos_only',
  });
}

describe('Messages (T192)', () => {
  const chats = [
    chat('a', '2026-12-23T02:30:00.000Z'),
    chat('b', '2026-12-23T01:10:00.000Z'),
    chat('c', null),
  ];

  it('goes to the photo that has waited longest, never the open one or an answered one', () => {
    expect(nextWaitingChat(chats, undefined)?.orderId).toBe('b');
    expect(nextWaitingChat(chats, 'b')?.orderId).toBe('a');
    expect(nextWaitingChat([chat('c', null)], undefined)).toBeNull();
  });

  it('reads a chat from an older server that sends no type or total', () => {
    expect(chats[0]?.type).toBeNull();
    expect(chats[0]?.total).toBeNull();
  });

  it('says how long a photo has waited in short words', () => {
    expect(messagesWords.waited(0)).toBe('1 min');
    expect(messagesWords.waited(40)).toBe('40 min');
    expect(messagesWords.waited(70)).toBe('1 hr 10');
    expect(messagesWords.waited(120)).toBe('2 hr');
    expect(messagesWords.waited(3 * 24 * 60)).toBe('3 days');
  });

  it('names the day of any time: today, yesterday, tomorrow, else the date', () => {
    const today = '2026-12-23';
    expect(whenAnyDay('2026-12-23T10:30:00+08:00', today)).toBe('Today, 10:30 AM');
    expect(whenAnyDay('2026-12-22T21:12:00+08:00', today)).toBe('Yesterday, 9:12 PM');
    expect(whenAnyDay('2026-12-24T16:00:00+08:00', today)).toBe('Tomorrow, 4 PM');
    expect(whenAnyDay('2026-12-18T09:00:00+08:00', today)).toBe('Fri 18 Dec, 9 AM');
  });

  it('keeps only a list it knows in the address', () => {
    expect(MessagesSearchSchema.parse({ show: 'all' }).show).toBe('all');
    expect(MessagesSearchSchema.parse({ show: 'nope' }).show).toBeUndefined();
  });
});
