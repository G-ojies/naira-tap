import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { ActivityIndicator, Linking, Pressable, ScrollView, Text, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import * as Haptics from 'expo-haptics'
import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { c } from '@/constants/theme'
import { readLink } from '@/lib/handoff'
import { formatFiat, formatToken, PayToken, tokenBySymbol } from '@/constants/tokens'
import { Button, Card, Label, Notice } from '@/components/ui'
import { WalletBar } from '@/components/wallet-bar'
import { CoinGeckoAttribution } from '@/components/attribution'
import { buildPaymentTx, fetchBalances, fromBaseUnits, parseRequestUrl, toBaseUnits } from '@/lib/solana-pay'
import { fetchQuote, formatUsdShort, Quote, quoteFor, TokenQuote } from '@/lib/quote'
import { useNetwork } from '@/features/network/use-network'
import { accountKey } from '@/utils/account-key'
import { formatError } from '@/utils/format-error'

function useNow(active: boolean) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!active) return
    const t = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(t)
  }, [active])
  return now
}

function SourceTag({ q }: { q: TokenQuote }) {
  const text = q.source === 'simple_price' ? 'CoinGecko price' : 'Onchain DEX price, converted from USD'
  return <Text style={{ color: c.muted, fontSize: 12 }}>{text}</Text>
}

export default function PayScreen() {
  const { link } = useLocalSearchParams<{ link: string }>()
  const url = readLink(link)
  const parsed = useMemo(() => {
    try {
      return { request: parseRequestUrl(String(url)), error: null }
    } catch (e) {
      return { request: null, error: formatError(e) }
    }
  }, [url])
  const request = parsed.request
  const { account, connection, signAndSendTransactions, disconnect } = useMobileWallet()
  const { getExplorerUrl } = useNetwork()
  const tokens = useMemo(
    () => (request ? request.accept.map((s) => tokenBySymbol(s)).filter((t): t is PayToken => !!t) : []),
    [request],
  )
  const [quote, setQuote] = useState<Quote | null>(null)
  const [quoteError, setQuoteError] = useState<string | null>(null)
  const [loadingQuote, setLoadingQuote] = useState(false)
  const [balances, setBalances] = useState<Record<string, number> | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState<string | null>(null)
  const [done, setDone] = useState<{ signature: string; token: PayToken; amount: number } | null>(null)

  const loadQuote = useCallback(async () => {
    if (!request) return
    setLoadingQuote(true)
    setQuoteError(null)
    setSendError(null)
    try {
      const q = await fetchQuote(request.currency, request.fiatAmount, tokens)
      setQuote(q)
      const refused = q.tokens.filter((t) => !t.liquidity.ok).length
      Haptics.notificationAsync(refused ? Haptics.NotificationFeedbackType.Warning : Haptics.NotificationFeedbackType.Success)
    } catch (e) {
      setQuoteError(formatError(e))
    } finally {
      setLoadingQuote(false)
    }
  }, [request, tokens])

  useEffect(() => {
    const t = setTimeout(loadQuote, 0)
    return () => clearTimeout(t)
  }, [loadQuote])

  useEffect(() => {
    if (!account) return
    fetchBalances(connection, accountKey(account))
      .then(setBalances)
      .catch((e) => {
        console.warn('balances', e, (e as Error)?.stack)
        setBalances(null)
      })
  }, [account, connection, done])

  const lockMs = (quote?.validForSeconds ?? 60) * 1000
  const now = useNow(!!quote && !done)
  const left = quote ? Math.max(0, Math.ceil((quote.receivedAt + lockMs - now) / 1000)) : 0
  const expired = !!quote && left === 0

  useEffect(() => {
    if (expired) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)
  }, [expired])

  if (!request) {
    return (
      <View style={{ padding: 16, gap: 12 }}>
        <Notice tone="bad" title="Cannot read this code">
          {parsed.error}
        </Notice>
        <Button title="Back" onPress={() => router.back()} />
      </View>
    )
  }

  function unitsFor(token: PayToken, tq: TokenQuote) {
    return toBaseUnits(tq.tokenAmount ?? 0, token.decimals)
  }

  async function pay() {
    if (!request || !quote || !account || !selected) return
    const token = tokenBySymbol(selected)!
    const tq = quoteFor(quote, token)
    if (!tq || !tq.tokenAmount || !tq.liquidity.ok) return
    if (expired) return setSendError('The rate lock ran out. Get a new quote.')
    setSending(true)
    setSendError(null)
    try {
      const units = unitsFor(token, tq)
      const amount = fromBaseUnits(units, token.decimals)
      const memo = `Naira Tap: ${formatFiat(request.fiatAmount, request.currency)} = ${amount} ${token.symbol} at CoinGecko ${quote.fetchedAt}`
      const { tx, minContextSlot, latestBlockhash } = await buildPaymentTx({
        connection,
        payer: accountKey(account),
        request,
        token,
        units,
        memo,
      })
      const signature = await signAndSendTransactions(tx, minContextSlot)
      await connection.confirmTransaction({ signature, ...latestBlockhash }, 'confirmed')
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      setDone({ signature, token, amount })
    } catch (e) {
      console.warn('pay', e, (e as Error)?.stack)
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)
      const msg = formatError(e)
      if (/Cancellation|Timeout|authoriz|auth token/i.test(msg)) {
        // The wallet session ended (some wallets expire it). Start a fresh one.
        await disconnect().catch(() => {})
        setSendError('The wallet closed the request. Connect your wallet again, then pay.')
      } else if (/payloads invalid|BlockhashNotFound|block height exceeded/i.test(msg)) {
        setSendError('The wallet could not send it in time, so nothing was paid. Tap Pay again.')
      } else {
        setSendError(msg)
      }
    } finally {
      setSending(false)
    }
  }

  if (done) {
    return (
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }}>
        <Card style={{ alignItems: 'center', paddingVertical: 28, backgroundColor: c.greenSoft, borderColor: c.green }}>
          <Text style={{ fontSize: 56 }}>✓</Text>
          <Text style={{ fontSize: 26, fontWeight: '900', color: c.green }}>Sent</Text>
          <Text style={{ fontSize: 20, fontWeight: '700', color: c.ink }}>
            {formatToken(done.amount, done.token.decimals)} {done.token.symbol}
          </Text>
          <Text style={{ color: c.muted }}>
            to {request.label} for {formatFiat(request.fiatAmount, request.currency)}
          </Text>
        </Card>
        <Button kind="secondary" title="View on Solana Explorer" onPress={() => Linking.openURL(getExplorerUrl(`tx/${done.signature}`))} />
        <Button title="Done" onPress={() => router.back()} />
      </ScrollView>
    )
  }

  const selectedToken = selected ? tokenBySymbol(selected) : null
  const selectedQuote = selectedToken ? quoteFor(quote, selectedToken) : null

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }}>
      <View style={{ alignItems: 'center', gap: 2 }}>
        <Text style={{ color: c.muted, fontWeight: '600' }}>Pay {request.label}</Text>
        <Text style={{ fontSize: 40, fontWeight: '900', color: c.ink }}>{formatFiat(request.fiatAmount, request.currency)}</Text>
      </View>

      <WalletBar />

      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Label>Pick a token</Label>
        {quote && !expired ? (
          <Text style={{ color: left <= 10 ? c.red : c.green, fontWeight: '800' }}>Rate locked · {left}s</Text>
        ) : null}
      </View>

      {loadingQuote && !quote ? <ActivityIndicator color={c.green} /> : null}
      {quoteError ? <Notice tone="bad">{quoteError}</Notice> : null}
      {expired ? (
        <Notice tone="warn" title="Rate lock ended">
          Prices move. Get a fresh quote before you pay.
        </Notice>
      ) : null}

      {quote
        ? tokens.map((token) => {
            const tq = quoteFor(quote, token)
            if (!tq) return null
            const amount = tq.tokenAmount ? fromBaseUnits(unitsFor(token, tq), token.decimals) : null
            const bal = balances?.[token.symbol]
            const short = balances != null && amount != null && (bal ?? 0) < amount
            const refused = !tq.liquidity.ok
            const disabled = refused || short || expired
            const on = selected === token.symbol
            return (
              <Pressable
                key={token.symbol}
                disabled={refused || expired}
                onPress={() => {
                  Haptics.selectionAsync()
                  setSelected(token.symbol)
                }}
                style={{
                  backgroundColor: c.card,
                  borderRadius: 16,
                  borderWidth: on ? 2 : 1,
                  borderColor: on ? c.green : c.line,
                  padding: 14,
                  gap: 6,
                  opacity: disabled && !on ? 0.75 : 1,
                }}
              >
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
                  <Text style={{ fontSize: 18, fontWeight: '800', color: c.ink }}>
                    {token.symbol}
                    {token.seeker ? <Text style={{ color: c.green, fontSize: 12 }}>  Seeker token</Text> : null}
                  </Text>
                  <Text style={{ fontSize: 18, fontWeight: '800', color: refused ? c.muted : c.ink }}>
                    {amount != null ? formatToken(amount, token.decimals) : 'no price'}
                  </Text>
                </View>
                {tq.priceFiat != null ? (
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Text style={{ color: c.muted, fontSize: 13 }}>
                      1 {token.symbol} = {formatFiat(tq.priceFiat, request.currency)}
                    </Text>
                    <SourceTag q={tq} />
                  </View>
                ) : null}
                {refused ? (
                  <Notice tone="bad" title="Not accepted">
                    {tq.liquidity.reason}
                  </Notice>
                ) : (
                  <Text style={{ color: c.green, fontSize: 13 }}>
                    Liquidity OK: {formatUsdShort(tq.liquidity.totalReserveUsd)} in pools against SOL, USDC or USDT
                  </Text>
                )}
                {account && balances ? (
                  <Text style={{ color: short ? c.red : c.muted, fontSize: 13 }}>
                    You hold {formatToken(bal ?? 0, token.decimals)} {token.symbol}
                    {short ? ' · not enough' : ''}
                  </Text>
                ) : null}
                {on && tq.liquidity.pools.length ? (
                  <View style={{ gap: 2, marginTop: 4 }}>
                    {tq.liquidity.pools.map((p, i) => (
                      <Text key={i} style={{ color: c.muted, fontSize: 12 }}>
                        {p.name} on {p.dex ?? 'DEX'}: {formatUsdShort(p.reserveUsd)} reserve
                      </Text>
                    ))}
                  </View>
                ) : null}
              </Pressable>
            )
          })
        : null}

      {quote ? <CoinGeckoAttribution extra={`Updated ${new Date(quote.fetchedAt).toLocaleTimeString()}`} /> : null}

      {sendError ? <Notice tone="bad">{sendError}</Notice> : null}

      {expired || (quoteError && !quote) ? (
        <Button title="Get a new quote" busy={loadingQuote} onPress={loadQuote} />
      ) : (
        <Button
          title={
            !account
              ? 'Connect a wallet to pay'
              : selectedToken && selectedQuote?.tokenAmount
                ? `Pay ${formatToken(fromBaseUnits(unitsFor(selectedToken, selectedQuote), selectedToken.decimals), selectedToken.decimals)} ${selectedToken.symbol}`
                : 'Pick a token'
          }
          busy={sending}
          disabled={
            !account ||
            !selectedToken ||
            !selectedQuote?.liquidity.ok ||
            (balances != null &&
              (balances[selectedToken.symbol] ?? 0) <
                fromBaseUnits(unitsFor(selectedToken, selectedQuote), selectedToken.decimals))
          }
          onPress={pay}
        />
      )}
      <Text style={{ color: c.muted, fontSize: 12, textAlign: 'center' }}>
        Devnet: you pay with test tokens. Each is priced as the real mainnet token. The shop receives the token you pick.
      </Text>
    </ScrollView>
  )
}
