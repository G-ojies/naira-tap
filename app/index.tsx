import React from 'react'
import { Pressable, ScrollView, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router } from 'expo-router'
import * as Haptics from 'expo-haptics'
import { c } from '@/constants/theme'
import { WalletBar } from '@/components/wallet-bar'
import { CoinGeckoAttribution } from '@/components/attribution'

function BigAction({ title, body, onPress, glyph }: { title: string; body: string; onPress: () => void; glyph: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => {
        Haptics.selectionAsync()
        onPress()
      }}
      style={({ pressed }) => ({
        backgroundColor: pressed ? c.greenSoft : c.card,
        borderRadius: 20,
        borderWidth: 1,
        borderColor: c.line,
        padding: 20,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 16,
      })}
    >
      <View style={{ width: 56, height: 56, borderRadius: 16, backgroundColor: c.green, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: '#fff', fontSize: 26, fontWeight: '800' }}>{glyph}</Text>
      </View>
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={{ fontSize: 20, fontWeight: '800', color: c.ink }}>{title}</Text>
        <Text style={{ color: c.muted }}>{body}</Text>
      </View>
    </Pressable>
  )
}

export default function Home() {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 16 }}>
        <View style={{ gap: 6, marginTop: 12 }}>
          <Text style={{ fontSize: 34, fontWeight: '900', color: c.ink }}>Naira Tap</Text>
          <Text style={{ fontSize: 16, color: c.muted }}>
            Set your price in naira. Your customer pays with the token they already hold. The amount comes from live CoinGecko
            prices.
          </Text>
        </View>
        <WalletBar />
        <BigAction glyph="₦" title="Charge a customer" body="Enter a price, pick tokens, show a Solana Pay code." onPress={() => router.push('/charge')} />
        <BigAction glyph="⌗" title="Scan to pay" body="Scan a shop's code with the camera and pay from your wallet." onPress={() => router.push('/scan')} />
        <Pressable onPress={() => router.push('/wallet')} hitSlop={8}>
          <Text style={{ color: c.green, fontWeight: '600', textAlign: 'center' }}>Wallet tools</Text>
        </Pressable>
        <View style={{ gap: 6, marginTop: 8 }}>
          <Text style={{ color: c.muted, fontSize: 12, textAlign: 'center' }}>
            Runs on Solana devnet with test tokens. Prices and pool data are live mainnet numbers.
          </Text>
          <CoinGeckoAttribution />
        </View>
      </ScrollView>
    </SafeAreaView>
  )
}
