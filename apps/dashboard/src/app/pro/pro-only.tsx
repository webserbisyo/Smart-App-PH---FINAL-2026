import type * as React from 'react';
import { Navigate } from '@tanstack/react-router';
import { useIsPro } from '../use-is-pro.js';

/** A page that is part of Pro: a Starter shop that types its address sees what Pro has instead. */
export function ProOnly({
  waiting,
  children,
}: {
  // While a shop that looks like Starter may still turn out to be on Pro.
  waiting: React.ReactNode;
  children: React.ReactNode;
}) {
  const { pro, checking } = useIsPro();
  if (checking) return waiting;
  return pro ? children : <Navigate to="/settings/pro" replace />;
}
