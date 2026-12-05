// Solana Pay helpers: build and read the shop's payment request, build the
// customer's transfer, and find a payment on chain by its reference key.
//
// The request is a standard Solana Pay transfer request
//   solana:<recipient>?reference=<key>&label=<shop>&message=<text>
// with no fixed amount or token, because the customer picks the token. Naira
// Tap adds three extra fields that other wallets ignore:
//   x-fiat (price), x-currency (NGN, USD, GHS, KES), x-accept (token symbols).

import {
  Connection,
  Keypair,
  ParsedTransactionWithMeta,
  PublicKey,
  SystemProgram,
  TransactionInstruction,
  TransactionMessage,
  VersionedTransaction,
} from '@solana/web3.js'
import {
  createAssociatedTokenAccountIdempotentInstruction,
  createTransferCheckedInstruction,
  getAssociatedTokenAddressSync,
} from '@solana/spl-token'
import { createMemoInstruction } from '@solana/spl-memo'
import { FIATS, Fiat, PAY_TOKENS, PayToken, tokenBySymbol } from '@/constants/tokens'

export type PayRequest = {
  recipient: string
  reference: string
  label: string
  message: string
  fiatAmount: number
  currency: Fiat
  accept: string[]
}

export function newReference() {
  return Keypair.generate().publicKey.toBase58()
}

export function buildRequestUrl(r: PayRequest) {
  const q = [
    ['reference', r.reference],
    ['label', r.label],
    ['message', r.message],
    ['x-fiat', String(r.fiatAmount)],
    ['x-currency', r.currency],
    ['x-accept', r.accept.join(',')],
  ]
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
    .join('&')
  return `solana:${r.recipient}?${q}`
}

export function parseRequestUrl(url: string): PayRequest {
  const m = /^solana:([1-9A-HJ-NP-Za-km-z]{32,44})\?(.*)$/.exec(url.trim())
  if (!m) throw new Error('This is not a Solana Pay code.')
  const params: Record<string, string> = {}
  for (const part of m[2].split('&')) {
    const [k, v = ''] = part.split('=')
    params[decodeURIComponent(k)] = decodeURIComponent(v.replace(/\+/g, ' '))
  }
  const currency = (params['x-currency'] || '').toUpperCase() as Fiat
  const fiatAmount = Number(params['x-fiat'])
  if (!FIATS.includes(currency) || !(fiatAmount > 0)) {
    throw new Error('This Solana Pay code has no shop price. Ask the shop to make the code in Naira Tap.')
  }
  if (!params.reference) throw new Error('This code has no reference key, so the shop could not see the payment.')
  new PublicKey(m[1])
  new PublicKey(params.reference)
  const accept = (params['x-accept'] || '').split(',').filter((s) => !!tokenBySymbol(s))
  return {
    recipient: m[1],
    reference: params.reference,
    label: params.label || 'Shop',
    message: params.message || '',
    fiatAmount,
    currency,
    accept: accept.length ? accept : PAY_TOKENS.map((t) => t.symbol),
  }
}

export function toBaseUnits(amount: number, decimals: number): bigint {
  // Round up so the shop never gets less than the quote.
  return BigInt(Math.ceil(amount * 10 ** decimals))
}

export function fromBaseUnits(units: bigint | number, decimals: number) {
  return Number(units) / 10 ** decimals
}

export async function buildPaymentTx(opts: {
  connection: Connection
  payer: PublicKey
  request: PayRequest
  token: PayToken
  units: bigint
  memo: string
}) {
  const { connection, payer, request, token, units, memo } = opts
  const recipient = new PublicKey(request.recipient)
  const reference = new PublicKey(request.reference)
  const ixs: TransactionInstruction[] = []
  let transfer: TransactionInstruction
  if (token.devnetMint === null) {
    transfer = SystemProgram.transfer({ fromPubkey: payer, toPubkey: recipient, lamports: units })
  } else {
    const mint = new PublicKey(token.devnetMint)
    const from = getAssociatedTokenAddressSync(mint, payer)
    const to = getAssociatedTokenAddressSync(mint, recipient, true)
    ixs.push(createAssociatedTokenAccountIdempotentInstruction(payer, to, recipient, mint))
    transfer = createTransferCheckedInstruction(from, mint, to, payer, units, token.decimals)
  }
  // Solana Pay: the reference rides on the transfer as a read-only key.
  transfer.keys.push({ pubkey: reference, isSigner: false, isWritable: false })
  ixs.push(transfer)
  ixs.push(createMemoInstruction(memo, [payer]))

  const {
    context: { slot: minContextSlot },
    value: latestBlockhash,
  } = await connection.getLatestBlockhashAndContext('confirmed')
  const message = new TransactionMessage({
    payerKey: payer,
    recentBlockhash: latestBlockhash.blockhash,
    instructions: ixs,
  }).compileToLegacyMessage()
  return { tx: new VersionedTransaction(message), minContextSlot, latestBlockhash }
}

export type FoundPayment = {
  signature: string
  token: PayToken
  amount: number
  memo: string | null
  blockTime: number | null
}

// Look for a confirmed transaction that carries the reference and pays the shop
// in one of the accepted tokens. Only reads Solana RPC, never CoinGecko.
export async function findPayment(connection: Connection, request: PayRequest): Promise<FoundPayment | null> {
  const sigs = await connection.getSignaturesForAddress(new PublicKey(request.reference), { limit: 10 }, 'confirmed')
  for (const s of sigs) {
    if (s.err) continue
    const tx = await connection.getParsedTransaction(s.signature, { maxSupportedTransactionVersion: 0, commitment: 'confirmed' })
    if (!tx?.meta || tx.meta.err) continue
    const found = readReceived(tx, request)
    if (found) return { ...found, signature: s.signature, blockTime: tx.blockTime ?? null }
  }
  return null
}

function readReceived(tx: ParsedTransactionWithMeta, request: PayRequest) {
  const meta = tx.meta!
  const keys = tx.transaction.message.accountKeys.map((k) => k.pubkey.toBase58())
  const memo = findMemo(tx)
  for (const symbol of request.accept) {
    const token = tokenBySymbol(symbol)
    if (!token) continue
    if (token.devnetMint === null) {
      const i = keys.indexOf(request.recipient)
      if (i < 0) continue
      const diff = meta.postBalances[i] - meta.preBalances[i]
      if (diff > 0) return { token, amount: fromBaseUnits(diff, 9), memo }
    } else {
      const owned = (list: typeof meta.postTokenBalances) =>
        (list || [])
          .filter((b) => b.mint === token.devnetMint && b.owner === request.recipient)
          .reduce((sum, b) => sum + BigInt(b.uiTokenAmount.amount), 0n)
      const diff = owned(meta.postTokenBalances) - owned(meta.preTokenBalances)
      if (diff > 0n) return { token, amount: fromBaseUnits(diff, token.decimals), memo }
    }
  }
  return null
}

function findMemo(tx: ParsedTransactionWithMeta): string | null {
  for (const ix of tx.transaction.message.instructions) {
    if ('parsed' in ix && ix.program === 'spl-memo') return String(ix.parsed)
  }
  return null
}

// Customer balances for the accepted tokens on devnet.
export async function fetchBalances(connection: Connection, owner: PublicKey) {
  const out: Record<string, number> = {}
  const [lamports, accounts] = await Promise.all([
    connection.getBalance(owner, 'confirmed'),
    connection.getParsedTokenAccountsByOwner(owner, {
      programId: new PublicKey('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA'),
    }),
  ])
  out.SOL = lamports / 1e9
  for (const a of accounts.value) {
    const info = a.account.data.parsed.info
    const token = PAY_TOKENS.find((t) => t.devnetMint === info.mint)
    if (token) out[token.symbol] = (out[token.symbol] || 0) + Number(info.tokenAmount.uiAmount || 0)
  }
  return out
}
