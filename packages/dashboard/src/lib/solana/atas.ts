import { address, type Address, type Instruction } from "@solana/kit";
import {
  findAssociatedTokenPda,
  getCreateAssociatedTokenIdempotentInstruction,
  TOKEN_PROGRAM_ADDRESS,
} from "@solana-program/token";
import { PublicKey } from "@solana/web3.js";
import { getConnection } from "./rpc";
import { accountExists } from "./resources";
import { asTransactionSigner } from "./signer";

export type AtaStatus = {
  mint: Address;
  owner: Address;
  ata: Address;
  exists: boolean;
};

export async function getAtaAddress(mint: string, owner: string): Promise<Address> {
  const [ata] = await findAssociatedTokenPda({
    mint: address(mint),
    owner: address(owner),
    tokenProgram: TOKEN_PROGRAM_ADDRESS,
  });
  return ata;
}

export async function checkAta(mint: string, owner: string): Promise<AtaStatus> {
  const ata = await getAtaAddress(mint, owner);
  const info = await getConnection().getAccountInfo(new PublicKey(ata));
  return {
    mint: address(mint),
    owner: address(owner),
    ata,
    exists: accountExists(info),
  };
}

export async function checkAtasForRecipients(
  mint: string,
  recipientWallets: string[],
): Promise<AtaStatus[]> {
  return Promise.all(recipientWallets.map((wallet) => checkAta(mint, wallet)));
}

/** Ix idempotente para crear el ATA; el payer conectado paga el rent. */
export async function buildCreateAtaInstruction(params: {
  payer: string;
  mint: string;
  owner: string;
}): Promise<Instruction> {
  const ata = await getAtaAddress(params.mint, params.owner);
  return getCreateAssociatedTokenIdempotentInstruction({
    payer: asTransactionSigner(params.payer),
    ata,
    owner: address(params.owner),
    mint: address(params.mint),
  });
}
