import { clusterApiUrl } from '@solana/web3.js'
import type { SolanaCluster } from '@wallet-ui/react-native-web3js'

export class AppConfig {
  static name = 'Naira Tap'
  // Shown to the wallet during connect. The proxy domain is the app's public home.
  static uri = 'https://naira-tap-proxy.vercel.app'
  // The app only ever talks to this proxy for prices. The CoinGecko key lives there, never in the APK.
  static proxyUrl = process.env.EXPO_PUBLIC_PROXY_URL || 'https://naira-tap-proxy.vercel.app'
  // Demo shop wallet on devnet. The merchant can switch to their own connected wallet.
  static demoShopWallet = 'FHj8w7MuuqMBeEKdFT2BXEEx9Xj6dZ18Z9cLiBmPr513'
  static networks: SolanaCluster[] = [
    {
      id: 'solana:devnet',
      label: 'Devnet',
      url: clusterApiUrl('devnet'),
    },
  ]
}
