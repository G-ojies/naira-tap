import React, { useEffect, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, Linking, Pressable, ScrollView, Text, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import * as Haptics from 'expo-haptics'
import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { c } from '@/constants/theme'
import { readLink, stashLink } from '@/lib/handoff'
import { formatFiat, formatToken } from '@/constants/tokens'
import { Qr } from '@/components/qr'
import { Button, Card, Label, Notice } from '@/components/ui'
import { CoinGeckoAttribution } from '@/components/attribution'
import { findPayment, FoundPayment, parseRequestUrl } from '@/lib/solana-pay'
import { fetchQuote, quoteFor } from '@/lib/quote'
import { notifyPaymentLanded, prepareNotifications } from '@/lib/notify'
import { useNetwork } from '@/features/network/use-network'

type Valued = { value: number; priceFiat: number } | { error: string }

export default function RequestScreen() {
  const { link } = useLocalSearchParams<{ link: string }>()
  const url = readLink(link)
  const request = useMemo(() => {
    try {
      return parseRequestUrl(url)
    } catch {
      return null
    }
  }, [url])
  const { connection } = useMobileWallet()
  const { getExplorerUrl } = useNetwork()
  const [paid, setPaid] = useState<FoundPayment | null>(null)
  const [valued, setValued] = useState<Valued | null>(null)
  const [checks, setChecks] = useState(0)
  const [rpcError, setRpcError] = useState<string | null>(null)
  const stopped = useRef(false)

  useEffect(() => {
    prepareNotifications()
  }, [])

  // Watch the chain for the reference key every 3 seconds. This reads Solana RPC only.
  useEffect(() => {
    stopped.current = false
    let timer: ReturnType<typeof setTimeout>
    if (!request) return
    const tick = async () => {
      if (stopped.current) return
      try {
        const found = await findPayment(connection, request)
        setRpcError(null)
        if (found && !stopped.current) {
          stopped.current = true
          setPaid(found)
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
          notifyPaymentLanded(
            `Paid: ${formatFiat(request.fiatAmount, request.currency)}`,
            `${formatToken(found.amount, found.token.decimals)} ${found.token.symbol} landed for ${request.label}.`,
          )
          // One price check to show what the payment is worth now.
          fetchQuote(request.currency, null, [found.token])
            .then((q) => {
              const tq = quoteFor(q, found.token)
              if (tq?.priceFiat) setValued({ value: tq.priceFiat * found.amount, priceFiat: tq.priceFiat })
              else setValued({ error: 'No price right now.' })
            })
            .catch((e) => setValued({ error: String(e.message || e) }))
          return
        }
      } catch {
        setRpcError('Cannot reach Solana right now. Still trying.')
      }
      setChecks((n) => n + 1)
      timer = setTimeout(tick, 3000)
    }
    tick()
    return () => {
      stopped.current = true
      clearTimeout(timer)
    }
  }, [connection, request])

  if (!request) {
    return (
      <View style={{ padding: 16, gap: 12 }}>
        <Notice tone="bad" title="This payment code is gone">
          Make a new charge.
        </Notice>
        <Button title="Back to charge" onPress={() => router.back()} />
      </View>
    )
  }

  if (paid) {
    const enough = valued && 'value' in valued ? valued.value >= request.fiatAmount * 0.98 : null
    return (
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }}>
        <Card style={{ alignItems: 'center', paddingVertical: 28, backgroundColor: c.greenSoft, borderColor: c.green }}>
          <Text style={{ fontSize: 56 }}>✓</Text>
          <Text style={{ fontSize: 28, fontWeight: '900', color: c.green }}>Payment received</Text>
          <Text style={{ fontSize: 20, fontWeight: '700', color: c.ink }}>
            {formatToken(paid.amount, paid.token.decimals)} {paid.token.symbol}
          </Text>
          <Text style={{ color: c.muted }}>for {formatFiat(request.fiatAmount, request.currency)}</Text>
        </Card>
        <Card>
          <Label>Worth now</Label>
          {!valued ? (
            <ActivityIndicator color={c.green} />
          ) : 'value' in valued ? (
            <>
              <Text style={{ fontSize: 22, fontWeight: '800', color: c.ink }}>{formatFiat(valued.value, request.currency)}</Text>
              <Text style={{ color: c.muted }}>
                At {formatFiat(valued.priceFiat, request.currency)} per {paid.token.symbol}, the live price of the real token.
              </Text>
              {enough === false ? (
                <Notice tone="warn">The price moved since the customer’s quote. This is below the asked price.</Notice>
              ) : null}
              <CoinGeckoAttribution />
            </>
          ) : (
            <Text style={{ color: c.muted }}>{valued.error}</Text>
          )}
        </Card>
        {paid.memo ? (
          <Card>
            <Label>Customer’s note</Label>
            <Text style={{ color: c.ink }}>{paid.memo.replace(/^\[\d+\]\s*/, '')}</Text>
          </Card>
        ) : null}
        <Notice tone="warn">
          You received {paid.token.symbol} (a devnet test token). On mainnet this would route through a swap to USDC. That swap
          is not built in this version.
        </Notice>
        <Button kind="secondary" title="View on Solana Explorer" onPress={() => Linking.openURL(getExplorerUrl(`tx/${paid.signature}`))} />
        <Button title="New charge" onPress={() => router.dismissTo('/charge')} />
      </ScrollView>
    )
  }

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }}>
      <View style={{ alignItems: 'center', gap: 2 }}>
        <Text style={{ color: c.muted, fontWeight: '600' }}>{request.label}</Text>
        <Text style={{ fontSize: 40, fontWeight: '900', color: c.ink }}>{formatFiat(request.fiatAmount, request.currency)}</Text>
        <Text style={{ color: c.muted }}>Pay with {request.accept.join(', ')}</Text>
      </View>
      <Qr value={url} size={320} />
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
        <ActivityIndicator color={c.green} />
        <Text style={{ color: c.ink, fontWeight: '600' }}>Waiting for payment</Text>
        <Text style={{ color: c.muted }}>· checked {checks}x</Text>
      </View>
      {rpcError ? <Notice tone="warn">{rpcError}</Notice> : null}
      <Button title="Customer pays on this phone" onPress={() => router.push({ pathname: '/pay', params: { link: stashLink(url) } })} />
      <Text style={{ color: c.muted, textAlign: 'center', fontSize: 13 }}>
        A customer with Naira Tap scans this code. The app watches Solana for the payment’s reference key and alerts you when it
        lands.
      </Text>
      <Pressable onPress={() => router.back()}>
        <Text style={{ color: c.red, textAlign: 'center', fontWeight: '600' }}>Cancel</Text>
      </Pressable>
    </ScrollView>
  )
}
