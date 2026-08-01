import type { DiscoveryResource } from "@20thcenturyboys/unbundled-x402-types";
import { normalizePath } from "@20thcenturyboys/unbundled-x402-types";

const resources = new Map<string, DiscoveryResource>();

function keyOf(owner: string, slug: string): string {
  return `${owner.trim()}:${slug.trim()}`;
}

/** Register a protected route so `/.well-known/unbundled.json` can list it. */
export function registerResourceForDiscovery(resource: DiscoveryResource): void {
  resources.set(keyOf(resource.owner, resource.slug), {
    slug: resource.slug.trim(),
    path: normalizePath(resource.path),
    owner: resource.owner.trim(),
    network: resource.network,
  });
}

export function listDiscoveryResources(): DiscoveryResource[] {
  return [...resources.values()].sort((a, b) => {
    const byOwner = a.owner.localeCompare(b.owner);
    return byOwner !== 0 ? byOwner : a.slug.localeCompare(b.slug);
  });
}

/** Test helper — clears in-memory registry. */
export function clearDiscoveryRegistry(): void {
  resources.clear();
}
