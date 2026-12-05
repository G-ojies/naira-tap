import { Linking, Pressable, Text } from 'react-native'
import { c } from '@/constants/theme'

// Required wherever CoinGecko data is shown.
export function CoinGeckoAttribution({ extra }: { extra?: string }) {
  return (
    <Pressable onPress={() => Linking.openURL('https://www.coingecko.com/en/api')} hitSlop={8}>
      <Text style={{ color: c.muted, fontSize: 12, textAlign: 'center' }}>
        {extra ? `${extra} · ` : ''}
        <Text style={{ color: c.green, textDecorationLine: 'underline' }}>Data by CoinGecko API</Text>
      </Text>
    </Pressable>
  )
}
