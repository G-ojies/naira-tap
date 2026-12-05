const cg = require('../lib/coingecko')

module.exports = function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.status(200).json({ ok: true, apiMode: cg.mode(), attribution: 'Data by CoinGecko API (https://www.coingecko.com/en/api)' })
}
