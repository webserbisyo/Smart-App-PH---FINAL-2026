import type * as React from 'react';
import { Link } from '@tanstack/react-router';
import type { StoredFile } from '@smartapp/core';

/**
 * A link to where a photo is used, so the owner can change it there; nothing when no
 * screen uses it. The rest of its props pass through, so a Button can be drawn as this link.
 */
export function WhereLink({
  file,
  ...shared
}: { file: StoredFile } & Pick<React.ComponentProps<'a'>, 'className' | 'children' | 'ref'>) {
  const use = file.usedBy;
  if (!use) return null;
  switch (use.kind) {
    case 'item':
      return <Link to="/catalog/$itemId" params={{ itemId: use.id }} {...shared} />;
    case 'order':
      return <Link to="/orders/$orderId" params={{ orderId: use.id }} {...shared} />;
    case 'category':
      return <Link to="/catalog/categories" {...shared} />;
    case 'logo':
    case 'banner':
    case 'cover':
      return <Link to="/editor" {...shared} />;
    case 'qr':
      return <Link to="/settings/payments" {...shared} />;
    case 'avatar':
      return <Link to="/settings/account" {...shared} />;
    case 'news':
      return <Link to="/members/news/$newsId" params={{ newsId: use.id }} {...shared} />;
    case 'prize':
      return <Link to="/members/stamp-card" {...shared} />;
    case 'member':
      return <Link to="/members" search={{ member: use.id }} {...shared} />;
  }
}
