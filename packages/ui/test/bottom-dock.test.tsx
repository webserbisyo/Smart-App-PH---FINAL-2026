// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { BottomDock } from '../src/compositions/bottom-dock';
import type { NavItem } from '../src/lib/nav';

function item(id: string, label: string, active: boolean, count?: number): NavItem {
  return { id, label, icon: null, link: <a href={`/${id}`} />, active, count };
}

describe('BottomDock', () => {
  afterEach(cleanup);

  const items: NavItem[] = [
    item('home', 'Home', true),
    item('orders', 'Orders', false, 4),
    item('catalog', 'Menu', false, 0),
    item('members', 'Members', false),
  ];

  it('marks only the active item with aria-current', () => {
    render(<BottomDock label="Main" items={items} />);
    expect(screen.getByRole('link', { name: /home/i }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('link', { name: /orders/i }).getAttribute('aria-current')).toBeNull();
    expect(screen.getByRole('link', { name: /members/i }).getAttribute('aria-current')).toBeNull();
  });

  it('shows a badge only when count is above 0', () => {
    const { container } = render(<BottomDock label="Main" items={items} />);
    const badges = container.querySelectorAll('[data-slot="badge"]');
    expect(badges).toHaveLength(1);
    expect(badges[0]?.textContent).toBe('4');
    expect(screen.getByRole('link', { name: /orders/i }).contains(badges[0] ?? null)).toBe(true);
  });

  it('marks More as active when one of its items is active', () => {
    render(
      <BottomDock
        label="Main"
        items={items.map((i) => ({ ...i, active: false }))}
        more={{ label: 'More', items: [item('settings', 'Settings', true)] }}
      />,
    );
    expect(screen.getByRole('button', { name: /more/i }).hasAttribute('data-active')).toBe(true);
  });

  it('puts the lifted action in the middle, after the first two items', () => {
    const { container } = render(
      <BottomDock
        label="Main"
        items={[items[0]!, items[1]!, items[3]!]}
        action={item('new', 'New order', false)}
        more={{ label: 'More', items: [items[2]!] }}
      />,
    );
    const labels = [...container.querySelectorAll('nav > a, nav > button')].map((el) =>
      el.textContent?.replace(/\d+/g, ''),
    );
    expect(labels).toEqual(['Home', 'Orders', 'New order', 'Members', 'More']);
    // Its name is on screen, not only for screen readers (T201).
    expect(screen.getByText('New order').className).not.toContain('sr-only');
  });
});
