import { address, type Address } from "@solana/kit";
import {
  getResourcePDADecoder,
  type ResourcePDA,
  X402_SOLANA_PROGRAM_ADDRESS,
} from "@20thcenturyboys/unbundled-x402-types";
import { PublicKey, type AccountInfo } from "@solana/web3.js";
import { getConnection } from "./rpc";

export type ListedResource = {
  address: Address;
  data: ResourcePDA;
};

/**
 * Lista ResourcePDAs de un owner. Offset 8 = primer campo después del
 * discriminador Anchor — no mover owner en el layout on-chain.
 */
export async function listResourcesByOwner(owner: string): Promise<ListedResource[]> {
  const connection = getConnection();
  const accounts = await connection.getProgramAccounts(
    new PublicKey(X402_SOLANA_PROGRAM_ADDRESS),
    {
      filters: [{ memcmp: { offset: 8, bytes: owner } }],
      commitment: "confirmed",
    },
  );

  const decoder = getResourcePDADecoder();
  const results: ListedResource[] = [];

  for (const { pubkey, account } of accounts) {
    try {
      const data = decoder.decode(account.data);
      results.push({
        address: address(pubkey.toBase58()),
        data,
      });
    } catch {
      // Layout viejo u otra cuenta del programa — saltar.
    }
  }

  results.sort((a, b) => a.data.slug.localeCompare(b.data.slug));
  return results;
}

export async function fetchResourceBySlug(
  owner: string,
  slug: string,
): Promise<ListedResource | null> {
  const all = await listResourcesByOwner(owner);
  return all.find((r) => r.data.slug === slug) ?? null;
}

export function accountExists(info: AccountInfo<Buffer> | null): boolean {
  return info !== null && info.lamports > 0;
}
