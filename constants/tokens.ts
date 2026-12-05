// Tokens a shop can accept.
//
// The app runs on devnet, where real BONK, SKR or JOB do not exist. Each entry
// pairs a devnet test mint (what the customer actually sends) with the real
// mainnet token it is priced as. Prices and pool data are always the real
// mainnet numbers from CoinGecko.
//
// coingeckoId set: priced with /simple/price in the shop's currency.
// coingeckoId empty: priced by mint with the onchain token price endpoint, the
// path that works for long-tail SPL tokens too.

export type PayToken = {
  symbol: string
  name: string
  devnetMint: string | null // null = native SOL
  decimals: number
  priceMint: string // mainnet mint used for CoinGecko lookups
  coingeckoId?: string
  seeker?: boolean
}

export const PAY_TOKENS: PayToken[] = [
  {
    symbol: 'SOL',
    name: 'Solana',
    devnetMint: null,
    decimals: 9,
    priceMint: 'So11111111111111111111111111111111111111112',
    coingeckoId: 'solana',
  },
  {
    symbol: 'USDC',
    name: 'USD Coin',
    devnetMint: '234ncajJBfiu5MZwZqExTjhzhotgWz1nqWJjzR6KpqMJ',
    decimals: 6,
    priceMint: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
    coingeckoId: 'usd-coin',
  },
  {
    symbol: 'SKR',
    name: 'Seeker',
    devnetMint: 'HdgQfwy4JgCMRP9ZLkAmAs7mHQNUivB31YX3gYJwnXM3',
    decimals: 6,
    priceMint: 'SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3',
    coingeckoId: 'seeker',
    seeker: true,
  },
  {
    symbol: 'BONK',
    name: 'Bonk',
    devnetMint: '8B7ZTHQeUUESHQQoLnCV7PLNYa8AG9uc2BrcKP7hbvSZ',
    decimals: 5,
    priceMint: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263',
  },
  {
    symbol: 'JOB',
    name: 'DogWifJob',
    devnetMint: 'HB2qdWpqxRVr1JdG6ZuWPmywbFMA1dhp1k9MAy8YSLWk',
    decimals: 6,
    priceMint: '9Pq7aLAbhDG2tTnS22cm6kuysZVcZpLFE368HWuypump',
  },
]

export function tokenBySymbol(symbol: string) {
  return PAY_TOKENS.find((t) => t.symbol === symbol)
}

export function tokenByDevnetMint(mint: string | null) {
  return PAY_TOKENS.find((t) => t.devnetMint === mint)
}

export type Fiat = 'NGN' | 'USD' | 'GHS' | 'KES'
export const FIATS: Fiat[] = ['NGN', 'USD', 'GHS', 'KES']
export const FIAT_SIGN: Record<Fiat, string> = { NGN: '₦', USD: '$', GHS: 'GH₵', KES: 'KSh ' }

export function formatFiat(value: number, fiat: Fiat) {
  if (value > 0 && value < 0.01) {
    // Tiny unit prices, like one BONK in naira: show 3 significant digits.
    return FIAT_SIGN[fiat] + value.toPrecision(3)
  }
  const digits = fiat === 'USD' ? 2 : value < 100 ? 2 : 0
  return FIAT_SIGN[fiat] + value.toLocaleString('en-US', { maximumFractionDigits: digits, minimumFractionDigits: digits })
}

// Token amounts: enough significant digits to be exact for a payment.
export function formatToken(value: number, decimals: number) {
  if (value === 0) return '0'
  if (value >= 1000) return value.toLocaleString('en-US', { maximumFractionDigits: 2 })
  if (value >= 1) return value.toLocaleString('en-US', { maximumFractionDigits: Math.min(decimals, 4) })
  return value.toPrecision(4).replace(/0+$/, '').replace(/\.$/, '')
}
