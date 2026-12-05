import { AppConfig } from '@/constants/app-config'
import { Fiat, PayToken } from '@/constants/tokens'

export type PoolInfo = { name: string; dex: string | null; reserveUsd: number; volume24hUsd: number }

export type TokenQuote = {
  mint: string
  coingeckoId: string | null
  priceFiat: number | null
  priceUsd: number | null
  source: 'simple_price' | 'onchain_token_price' | null
  tokenAmount: number | null
  liquidity: {
    ok: boolean
    reason: string | null
    totalReserveUsd: number | null
    deepestReserveUsd?: number
    minUsd?: number
    pools: PoolInfo[]
  }
}

export type Quote = {
  vs: string
  amount: number | null
  fiatPerUsd: number
  fetchedAt: string
  validForSeconds: number
  apiMode: 'pro' | 'public'
  endpoints: string[]
  tokens: TokenQuote[]
  receivedAt: number // local clock, used for the rate lock countdown
}

export async function fetchQuote(fiat: Fiat, amount: number | null, tokens: PayToken[]): Promise<Quote> {
  const list = tokens.map((t) => (t.coingeckoId ? `${t.priceMint}:${t.coingeckoId}` : t.priceMint)).join(',')
  const params = `vs=${fiat.toLowerCase()}&tokens=${list}` + (amount != null ? `&amount=${amount}` : '')
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 20000)
  try {
    const res = await fetch(`${AppConfig.proxyUrl}/api/quote?${params}`, { signal: controller.signal })
    const body = await res.json()
    if (!res.ok) throw new Error(body?.error || `Price service error ${res.status}`)
    return { ...body, receivedAt: Date.now() }
  } catch (e: any) {
    if (e?.name === 'AbortError') throw new Error('The price service took too long. Check your connection and try again.')
    throw e
  } finally {
    clearTimeout(timer)
  }
}

export function quoteFor(quote: Quote | null, token: PayToken) {
  return quote?.tokens.find((q) => q.mint === token.priceMint) ?? null
}

export function formatUsdShort(v: number | null | undefined) {
  if (v == null) return 'n/a'
  if (v >= 1e9) return `$${(v / 1e9).toFixed(1)}B`
  if (v >= 1e6) return `$${(v / 1e6).toFixed(1)}M`
  if (v >= 1e3) return `$${(v / 1e3).toFixed(1)}K`
  if (v < 1) return 'under $1'
  return `$${v.toFixed(0)}`
}
