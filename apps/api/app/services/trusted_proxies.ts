import { defineConfig } from '@adonisjs/core/http';

type Trusts = (address: string, distance: number) => boolean;

/**
 * Whose `X-Forwarded-*` headers to believe, from a comma-separated list of addresses,
 * subnets and the names `loopback`, `linklocal` and `uniquelocal`. "false" trusts nobody.
 */
export function trustedProxies(list: string): Trusts {
  const names = list
    .split(',')
    .map((name) => name.trim())
    .filter((name) => name && name !== 'false');
  // Adonis takes one name; let it read each of ours.
  const checks = names.map((name) => defineConfig({ trustProxy: name }).trustProxy);
  return (address, distance) => checks.some((trusts) => trusts(address, distance));
}
