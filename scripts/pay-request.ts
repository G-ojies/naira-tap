// Dev helper: pay a Naira Tap request link from the command line, as a second
// phone would. Uses the same quote and transaction code as the app.
//
//   npx tsx scripts/pay-request.ts '<solana:... link>' SOL ~/.config/solana/demo/mock-wallet-demo.json
//
// Devnet only.
import { readFileSync } from 'node:fs'
import { Connection, Keypair, clusterApiUrl } from '@solana/web3.js'
import { buildPaymentTx, findPayment, fromBaseUnits, parseRequestUrl, toBaseUnits } from '../lib/solana-pay'
import { fetchQuote, quoteFor } from '../lib/quote'
import { tokenBySymbol, formatFiat, formatToken } from '../constants/tokens'

async function main() {
  const [url, symbol, keyPath] = process.argv.slice(2)
  if (!url || !symbol || !keyPath) throw new Error('usage: pay-request.ts <link> <SYMBOL> <keypair.json>')
  const payer = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(keyPath, 'utf8'))))
  const request = parseRequestUrl(url)
  const token = tokenBySymbol(symbol)
  if (!token || !request.accept.includes(symbol)) throw new Error(`${symbol} is not accepted by this shop`)
  const quote = await fetchQuote(request.currency, request.fiatAmount, [token])
  const tq = quoteFor(quote, token)!
  console.log(`price ${symbol} = ${tq.priceFiat} ${request.currency} (${tq.source}), liquidity ok=${tq.liquidity.ok} ${tq.liquidity.reason ?? ''}`)
  if (!tq.liquidity.ok || !tq.tokenAmount) return
  const units = toBaseUnits(tq.tokenAmount, token.decimals)
  const amount = fromBaseUnits(units, token.decimals)
  const connection = new Connection(clusterApiUrl('devnet'), 'confirmed')
  const memo = `Naira Tap: ${formatFiat(request.fiatAmount, request.currency)} = ${amount} ${symbol} at CoinGecko ${quote.fetchedAt}`
  const { tx, latestBlockhash } = await buildPaymentTx({ connection, payer: payer.publicKey, request, token, units, memo })
  tx.sign([payer])
  const signature = await connection.sendTransaction(tx)
  await connection.confirmTransaction({ signature, ...latestBlockhash }, 'confirmed')
  console.log('sent', signature)
  const found = await findPayment(connection, request)
  console.log('found by reference:', found ? `${found.amount} ${found.token.symbol} memo=${found.memo}` : 'no')
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
