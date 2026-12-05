import { Text, View } from 'react-native'
import { ellipsify } from '@/utils/ellipsify'
import React from 'react'
import { AccountFeatureGetBalance } from '@/features/account/account-feature-get-balance'
import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { appStyles } from '@/constants/app-styles'
import { AccountFeatureSignMessage } from '@/features/account/account-feature-sign-message'
import { AccountFeatureSignTransaction } from '@/features/account/account-feature-sign-transaction'
import { AccountFeatureSignIn } from '@/features/account/account-feature-sign-in'
import { AccountFeatureDisconnect } from '@/features/account/account-feature-disconnect'
import { AccountFeatureConnect } from '@/features/account/account-feature-connect'
import { accountKey } from '@/utils/account-key'

export function AccountFeatureIndex() {
  const { account } = useMobileWallet()
  const address = account ? accountKey(account) : null

  return (
    <View style={appStyles.stack}>
      <Text style={appStyles.title}>Account</Text>
      {account && address ? (
        <View style={appStyles.stack}>
          <View style={appStyles.card}>
            <Text>Connected to {ellipsify(address.toString(), 8)}</Text>
            <AccountFeatureGetBalance address={address} />
          </View>
          <AccountFeatureSignIn address={address} />
          <AccountFeatureSignMessage address={address} />
          <AccountFeatureSignTransaction address={address} />
          <AccountFeatureDisconnect />
        </View>
      ) : (
        <AccountFeatureConnect />
      )}
    </View>
  )
}
