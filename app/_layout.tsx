import { Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import 'react-native-reanimated'
import { AppProviders } from '@/components/app-providers'
import { c } from '@/constants/theme'

export default function RootLayout() {
  return (
    <AppProviders>
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: c.bg },
          headerShadowVisible: false,
          headerTintColor: c.ink,
          headerTitleStyle: { fontWeight: '700' },
          contentStyle: { backgroundColor: c.bg },
        }}
      >
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="charge" options={{ title: 'Charge' }} />
        <Stack.Screen name="request" options={{ title: 'Payment code' }} />
        <Stack.Screen name="pay" options={{ title: 'Pay' }} />
        <Stack.Screen name="scan" options={{ title: 'Scan to pay' }} />
        <Stack.Screen name="wallet" options={{ title: 'Wallet tools' }} />
      </Stack>
      <StatusBar style="dark" />
    </AppProviders>
  )
}
