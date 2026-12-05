// GET /api/quote?vs=ngn&amount=5000&tokens=<mint>[:<coingeckoId>],...
// For each token: price in the chosen fiat, its source, and a liquidity check
// built from the token's top pools on Solana. All numbers come from CoinGecko.

const cg = require('../lib/coingecko')

const FIATS = ['ngn', 'usd', 'ghs', 'kes']
const MIN_LIQUIDITY_USD = Number(process.env.MIN_LIQUIDITY_USD || 10000)
// A single payment should be small next to the deepest pool, or the merchant
// could not sell it at the quoted price.
const MAX_SHARE_OF_POOL = 0.02
const MINT_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/
const ID_RE = /^[a-z0-9-]{1,64}$/

function parseTokens(raw) {
  if (!raw) return []
  return String(raw)
    .split(',')
    .slice(0, 8)
    .map((part) => {
      const [mint, id] = part.split(':')
      if (!MINT_RE.test(mint || '')) return null
      if (id && !ID_RE.test(id)) return null
      return { mint, id: id || null }
    })
    .filter(Boolean)
}

// Only pools against SOL, USDC or USDT count: those are the pools a shop could
// actually sell into. Pools against unknown tokens can show huge fake reserves.
const CASH_SIDE = new Set([
  'So11111111111111111111111111111111111111112',
  'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
  'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB',
])

function counterpart(pool, mint) {
  const base = (pool.relationships?.base_token?.data?.id || '').replace(/^solana_/, '')
  const quote = (pool.relationships?.quote_token?.data?.id || '').replace(/^solana_/, '')
  return base === mint ? quote : base
}

function liquidityVerdict(mint, pools, amountUsd) {
  const cashable = (pools || []).filter((p) => CASH_SIDE.has(counterpart(p, mint)) && counterpart(p, mint) !== mint)
  cashable.sort((a, b) => Number(b.attributes.reserve_in_usd || 0) - Number(a.attributes.reserve_in_usd || 0))
  const list = cashable.slice(0, 3).map((p) => ({
    name: p.attributes.name,
    dex: p.relationships?.dex?.data?.id || null,
    address: p.attributes.address,
    reserveUsd: p.attributes.reserve_in_usd == null ? 0 : Number(p.attributes.reserve_in_usd),
    volume24hUsd: Number(p.attributes.volume_usd?.h24 || 0),
  }))
  const totalUsd = list.reduce((s, p) => s + p.reserveUsd, 0)
  const deepest = list.reduce((m, p) => Math.max(m, p.reserveUsd), 0)
  let ok = true
  let reason = null
  if (list.length === 0) {
    ok = false
    reason = 'No pools against SOL, USDC or USDT found for this token on Solana. The shop could not swap it back to cash.'
  } else if (totalUsd < MIN_LIQUIDITY_USD) {
    ok = false
    const held = totalUsd < 1 ? 'less than $1' : `about $${Math.round(totalUsd).toLocaleString('en-US')}`
    reason = `Its pools against SOL, USDC or USDT hold ${held} in total. The shop needs at least $${MIN_LIQUIDITY_USD.toLocaleString('en-US')} so it can sell what it receives.`
  } else if (amountUsd != null && deepest > 0 && amountUsd > deepest * MAX_SHARE_OF_POOL) {
    ok = false
    reason = `This payment would be more than ${MAX_SHARE_OF_POOL * 100}% of the biggest pool. Selling it would move the price too much.`
  }
  return { ok, reason, totalReserveUsd: totalUsd, deepestReserveUsd: deepest, minUsd: MIN_LIQUIDITY_USD, pools: list }
}

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  const vs = String(req.query.vs || 'ngn').toLowerCase()
  if (!FIATS.includes(vs)) return res.status(400).json({ error: `vs must be one of ${FIATS.join(', ')}` })
  const amount = req.query.amount == null ? null : Number(req.query.amount)
  if (amount != null && !(amount > 0 && amount < 1e12)) return res.status(400).json({ error: 'amount must be a positive number' })
  const tokens = parseTokens(req.query.tokens)
  if (tokens.length === 0) return res.status(400).json({ error: 'tokens is required: mint[:coingeckoId],...' })

  const endpoints = new Set()
  try {
    const rates = await cg.exchangeRates()
    endpoints.add(rates.endpoint)
    const r = rates.data.rates
    const fiatPerUsd = r[vs].value / r.usd.value

    const ids = tokens.filter((t) => t.id).map((t) => t.id)
    let simple = {}
    if (ids.length) {
      const sp = await cg.simplePrice(ids, [vs, 'usd'])
      endpoints.add(sp.endpoint)
      simple = sp.data
    }

    const needOnchain = tokens.filter((t) => !t.id || !simple[t.id] || simple[t.id][vs] == null).map((t) => t.mint)
    let onchain = {}
    if (needOnchain.length) {
      const op = await cg.onchainTokenPrice('solana', needOnchain)
      endpoints.add(op.endpoint)
      onchain = op.data?.data?.attributes?.token_prices || {}
    }

    const out = []
    for (const t of tokens) {
      let priceFiat = null
      let priceUsd = null
      let source = null
      if (t.id && simple[t.id] && simple[t.id][vs] != null) {
        priceFiat = Number(simple[t.id][vs])
        priceUsd = Number(simple[t.id].usd)
        source = 'simple_price'
      } else if (onchain[t.mint] != null) {
        priceUsd = Number(onchain[t.mint])
        priceFiat = priceUsd * fiatPerUsd
        source = 'onchain_token_price'
      }
      let liquidity
      try {
        const pools = await cg.tokenTopPools('solana', t.mint)
        endpoints.add(pools.endpoint)
        const amountUsd = amount != null && priceFiat ? amount / fiatPerUsd : null
        liquidity = liquidityVerdict(t.mint, pools.data?.data, amountUsd)
      } catch (e) {
        console.error('pools', t.mint, e.message)
        liquidity = { ok: false, reason: 'Could not load pool data right now. Try again in a minute.', pools: [], totalReserveUsd: null }
      }
      if (priceFiat == null) {
        liquidity = { ...liquidity, ok: false, reason: 'CoinGecko has no price for this token.' }
      }
      out.push({
        mint: t.mint,
        coingeckoId: t.id,
        priceFiat,
        priceUsd,
        source,
        tokenAmount: amount != null && priceFiat ? amount / priceFiat : null,
        liquidity,
      })
    }

    res.setHeader('Cache-Control', 's-maxage=15, stale-while-revalidate=30')
    return res.status(200).json({
      vs,
      amount,
      fiatPerUsd,
      fetchedAt: new Date().toISOString(),
      validForSeconds: 60,
      apiMode: cg.mode(),
      endpoints: [...endpoints],
      attribution: 'Data by CoinGecko API (https://www.coingecko.com/en/api)',
      tokens: out,
    })
  } catch (e) {
    return res.status(502).json({ error: 'CoinGecko is not answering right now. Try again shortly.', detail: String(e.message || e) })
  }
}
