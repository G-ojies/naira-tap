import React, { useEffect, useState } from 'react'
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native'
import { router } from 'expo-router'
import * as Haptics from 'expo-haptics'
import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { PublicKey } from '@solana/web3.js'
import { c } from '@/constants/theme'
import { stashLink } from '@/lib/handoff'
import { AppConfig } from '@/constants/app-config'
import { FIATS, FIAT_SIGN, Fiat, PAY_TOKENS } from '@/constants/tokens'
import { Button, Card, Label, Notice } from '@/components/ui'
import { DEFAULT_SHOP, loadShop, saveShop, ShopSettings } from '@/lib/shop'
import { buildRequestUrl, newReference } from '@/lib/solana-pay'
import { ellipsify } from '@/utils/ellipsify'

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '00', '0', '⌫']

function Chip({ on, label, onPress, sub }: { on: boolean; label: string; onPress: () => void; sub?: string }) {
  return (
    <Pressable
      onPress={() => {
        Haptics.selectionAsync()
        onPress()
      }}
      style={{
        paddingVertical: 8,
        paddingHorizontal: 14,
        borderRadius: 999,
        borderWidth: 1.5,
        borderColor: on ? c.green : c.line,
        backgroundColor: on ? c.greenSoft : c.card,
      }}
    >
      <Text style={{ color: on ? c.green : c.muted, fontWeight: '700' }}>
        {label}
        {sub ? <Text style={{ fontWeight: '400' }}> {sub}</Text> : null}
      </Text>
    </Pressable>
  )
}

export default function Charge() {
  const { account } = useMobileWallet()
  const [shop, setShop] = useState<ShopSettings>(DEFAULT_SHOP)
  const [digits, setDigits] = useState('')
  const [editWallet, setEditWallet] = useState(false)
  const [walletDraft, setWalletDraft] = useState('')

  useEffect(() => {
    loadShop().then(setShop)
  }, [])

  function update(next: Partial<ShopSettings>) {
    const s = { ...shop, ...next }
    setShop(s)
    saveShop(s)
  }

  function press(k: string) {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
    if (k === '⌫') return setDigits((d) => d.slice(0, -1))
    setDigits((d) => (d + k).replace(/^0+/, '').slice(0, 10))
  }

  const amount = Number(digits || '0')
  const walletOk = (() => {
    try {
      new PublicKey(shop.wallet)
      return true
    } catch {
      return false
    }
  })()

  function createCode() {
    const url = buildRequestUrl({
      recipient: shop.wallet,
      reference: newReference(),
      label: shop.name,
      message: `${FIAT_SIGN[shop.currency]}${amount.toLocaleString('en-US')} at ${shop.name}`,
      fiatAmount: amount,
      currency: shop.currency,
      accept: shop.accept,
    })
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
    router.push({ pathname: '/request', params: { link: stashLink(url) } })
  }

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }}>
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        {FIATS.map((f) => (
          <Chip key={f} on={shop.currency === f} label={f} onPress={() => update({ currency: f as Fiat })} />
        ))}
      </View>

      <Card style={{ alignItems: 'center', paddingVertical: 20 }}>
        <Label>Price</Label>
        <Text style={{ fontSize: 46, fontWeight: '900', color: amount ? c.ink : c.line }} numberOfLines={1} adjustsFontSizeToFit>
          {FIAT_SIGN[shop.currency]}
          {amount.toLocaleString('en-US')}
        </Text>
      </Card>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 8 }}>
        {KEYS.map((k) => (
          <Pressable
            key={k}
            onPress={() => press(k)}
            onLongPress={() => k === '⌫' && setDigits('')}
            style={({ pressed }) => ({
              width: '32%',
              paddingVertical: 14,
              borderRadius: 14,
              backgroundColor: pressed ? c.greenSoft : c.card,
              borderWidth: 1,
              borderColor: c.line,
              alignItems: 'center',
            })}
          >
            <Text style={{ fontSize: 24, fontWeight: '700', color: c.ink }}>{k}</Text>
          </Pressable>
        ))}
      </View>

      <Label>Accept these tokens</Label>
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        {PAY_TOKENS.map((t) => {
          const on = shop.accept.includes(t.symbol)
          return (
            <Chip
              key={t.symbol}
              on={on}
              label={t.symbol}
              sub={t.seeker ? 'Seeker' : undefined}
              onPress={() =>
                update({ accept: on ? shop.accept.filter((s) => s !== t.symbol) : [...shop.accept, t.symbol] })
              }
            />
          )
        })}
      </View>

      <Card>
        <Label>Shop</Label>
        <TextInput
          value={shop.name}
          onChangeText={(name) => update({ name })}
          style={{ fontSize: 17, color: c.ink, borderBottomWidth: 1, borderColor: c.line, paddingVertical: 4 }}
          maxLength={40}
        />
        <Label>Paid into</Label>
        {editWallet ? (
          <View style={{ gap: 8 }}>
            <TextInput
              value={walletDraft}
              onChangeText={setWalletDraft}
              placeholder="Wallet address"
              autoCapitalize="none"
              autoCorrect={false}
              style={{ fontSize: 14, color: c.ink, borderWidth: 1, borderColor: c.line, borderRadius: 10, padding: 10 }}
            />
            <Button
              kind="quiet"
              title="Save address"
              onPress={() => {
                update({ wallet: walletDraft.trim() })
                setEditWallet(false)
              }}
            />
          </View>
        ) : (
          <Text style={{ color: c.ink, fontSize: 15 }}>
            {ellipsify(shop.wallet, 6)}
            {shop.wallet === AppConfig.demoShopWallet ? '  (demo shop wallet)' : ''}
          </Text>
        )}
        <View style={{ flexDirection: 'row', gap: 16, flexWrap: 'wrap' }}>
          {account && account.address.toString() !== shop.wallet ? (
            <Pressable onPress={() => update({ wallet: account.address.toString() })}>
              <Text style={{ color: c.green, fontWeight: '600' }}>Use my connected wallet</Text>
            </Pressable>
          ) : null}
          {shop.wallet !== AppConfig.demoShopWallet ? (
            <Pressable onPress={() => update({ wallet: AppConfig.demoShopWallet })}>
              <Text style={{ color: c.green, fontWeight: '600' }}>Use demo shop wallet</Text>
            </Pressable>
          ) : null}
          {!editWallet ? (
            <Pressable
              onPress={() => {
                setWalletDraft(shop.wallet)
                setEditWallet(true)
              }}
            >
              <Text style={{ color: c.green, fontWeight: '600' }}>Type an address</Text>
            </Pressable>
          ) : null}
        </View>
      </Card>

      {!walletOk ? <Notice tone="bad">That wallet address is not valid.</Notice> : null}
      <Button
        title={amount ? `Create payment code` : 'Enter a price'}
        disabled={!amount || !walletOk || shop.accept.length === 0}
        onPress={createCode}
      />
    </ScrollView>
  )
}
