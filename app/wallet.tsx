import React from 'react'
import { ScrollView } from 'react-native'
import { AccountFeatureIndex } from '@/features/account/account-feature-index'
import { NetworkFeatureIndex } from '@/features/network/network-feature-index'

// The template's wallet checks (sign in, sign message, send a memo transaction), kept for testing.
export default function WalletTools() {
  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 16 }}>
      <AccountFeatureIndex />
      <NetworkFeatureIndex />
    </ScrollView>
  )
}
