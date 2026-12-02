/**
 * True only on a laptop or staging (T140). The live API never loads the billing Test tools module, and the
 * service checks again, so a wrong setting can never move a paying shop's plan.
 */
export function testToolsAllowed(env: string | undefined): boolean {
  return env === 'development' || env === 'staging';
}
