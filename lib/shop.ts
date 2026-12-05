import AsyncStorage from '@react-native-async-storage/async-storage'
import { AppConfig } from '@/constants/app-config'
import { Fiat } from '@/constants/tokens'

export type ShopSettings = { name: string; wallet: string; currency: Fiat; accept: string[] }

const KEY = 'naira-tap/shop'
export const DEFAULT_SHOP: ShopSettings = {
  name: 'Mama Ngozi Provisions',
  wallet: AppConfig.demoShopWallet,
  currency: 'NGN',
  accept: ['SOL', 'USDC', 'SKR', 'BONK', 'JOB'],
}

export async function loadShop(): Promise<ShopSettings> {
  try {
    const raw = await AsyncStorage.getItem(KEY)
    return raw ? { ...DEFAULT_SHOP, ...JSON.parse(raw) } : DEFAULT_SHOP
  } catch {
    return DEFAULT_SHOP
  }
}

export async function saveShop(s: ShopSettings) {
  await AsyncStorage.setItem(KEY, JSON.stringify(s))
}
