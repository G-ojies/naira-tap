import React, { useState } from 'react'
import { Text, View } from 'react-native'
import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import * as Haptics from 'expo-haptics'
import { c } from '@/constants/theme'
import { ellipsify } from '@/utils/ellipsify'
import { formatError } from '@/utils/format-error'
import { Button } from '@/components/ui'

// Connect with Mobile Wallet Adapter: the phone's wallet app opens, the user approves.
export function WalletBar() {
  const { account, connect } = useMobileWallet()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  if (account) {
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: c.green }} />
        <Text style={{ color: c.ink, fontWeight: '600' }}>Wallet {ellipsify(account.address.toString(), 4)}</Text>
        <Text style={{ color: c.muted }}>· devnet</Text>
      </View>
    )
  }
  return (
    <View style={{ gap: 6 }}>
      <Button
        title="Connect wallet"
        kind="secondary"
        busy={busy}
        onPress={async () => {
          setBusy(true)
          setError(null)
          try {
            await connect()
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
          } catch (e) {
            setError(formatError(e))
          } finally {
            setBusy(false)
          }
        }}
      />
      {error ? <Text style={{ color: c.red }}>{error}</Text> : null}
    </View>
  )
}
