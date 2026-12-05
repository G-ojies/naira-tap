// The only module that talks to CoinGecko.
// With COINGECKO_API_KEY set it uses the pro API (header x-cg-pro-api-key).
// Without it, it falls back to the keyless public endpoints:
//   api.coingecko.com/api/v3 for coin data, api.geckoterminal.com/api/v2 for onchain data.
// Responses are cached in memory for a short time to stay inside rate limits.

const KEY = process.env.COINGECKO_API_KEY || ''
const PRO = 'https://pro-api.coingecko.com/api/v3'
const PUBLIC = 'https://api.coingecko.com/api/v3'
const PUBLIC_ONCHAIN = 'https://api.geckoterminal.com/api/v2'

const cache = new Map()

function mode() {
  return KEY ? 'pro' : 'public'
}

async function getJson(url, ttlMs) {
  const hit = cache.get(url)
  if (hit && hit.until > Date.now()) return hit.data
  const headers = { accept: 'application/json' }
  if (KEY) headers['x-cg-pro-api-key'] = KEY
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(10000) })
  if (!res.ok) {
    // Serve a stale copy rather than fail when we are rate limited.
    if (hit) return hit.data
    const err = new Error(`CoinGecko ${res.status} for ${redact(url)}`)
    err.status = res.status
    throw err
  }
  const data = await res.json()
  cache.set(url, { data, until: Date.now() + ttlMs })
  if (cache.size > 500) cache.delete(cache.keys().next().value)
  return data
}

function redact(url) {
  return url.replace(/x_cg_[a-z_]+=[^&]+/g, 'key=***')
}

// Path for coin endpoints, e.g. "/simple/price?ids=solana"
function coinUrl(path) {
  return (KEY ? PRO : PUBLIC) + path
}

// Path for onchain endpoints, e.g. "/networks/solana/tokens/<mint>/pools"
function onchainUrl(path) {
  return KEY ? `${PRO}/onchain${path}` : PUBLIC_ONCHAIN + path
}

// Returns the endpoint path as documented by CoinGecko, for display.
function endpointLabel(kind, path) {
  return kind === 'onchain' ? `/onchain${path}` : path
}

async function simplePrice(ids, vs) {
  const path = `/simple/price?ids=${ids.map(encodeURIComponent).join(',')}&vs_currencies=${vs.join(',')}&include_last_updated_at=true`
  return { data: await getJson(coinUrl(path), 30000), endpoint: endpointLabel('coin', path.split('?')[0]) }
}

async function exchangeRates() {
  const path = '/exchange_rates'
  return { data: await getJson(coinUrl(path), 600000), endpoint: path }
}

async function onchainTokenPrice(network, addresses) {
  const path = `/simple/networks/${network}/token_price/${addresses.join(',')}`
  return { data: await getJson(onchainUrl(path), 30000), endpoint: endpointLabel('onchain', '/simple/networks/{network}/token_price/{addresses}') }
}

async function tokenTopPools(network, address) {
  const path = `/networks/${network}/tokens/${address}/pools?page=1`
  return { data: await getJson(onchainUrl(path), 300000), endpoint: endpointLabel('onchain', '/networks/{network}/tokens/{address}/pools') }
}

async function tokenInfo(network, address) {
  const path = `/networks/${network}/tokens/${address}`
  return { data: await getJson(onchainUrl(path), 300000), endpoint: endpointLabel('onchain', '/networks/{network}/tokens/{address}') }
}

module.exports = { mode, simplePrice, exchangeRates, onchainTokenPrice, tokenTopPools, tokenInfo }
