import { PublicKey } from '@solana/web3.js'

// After an app restart, @wallet-ui restores the cached account from JSON and
// `address` comes back as a base58 string, not a PublicKey. Normalize it.
export function accountKey(account: { address: PublicKey | string }): PublicKey {
  return new PublicKey(account.address.toString())
}
