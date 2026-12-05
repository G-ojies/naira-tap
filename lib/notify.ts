import * as Notifications from 'expo-notifications'
import { Platform } from 'react-native'

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
})

let ready: Promise<boolean> | null = null

export function prepareNotifications() {
  if (!ready) {
    ready = (async () => {
      if (Platform.OS === 'android') {
        await Notifications.setNotificationChannelAsync('payments', {
          name: 'Payments',
          // eslint-disable-next-line import/namespace
          importance: Notifications.AndroidImportance.HIGH,
          vibrationPattern: [0, 200, 100, 200],
        })
      }
      const current = await Notifications.getPermissionsAsync()
      if (current.granted) return true
      const asked = await Notifications.requestPermissionsAsync()
      return asked.granted
    })().catch(() => false)
  }
  return ready
}

export async function notifyPaymentLanded(title: string, body: string) {
  const ok = await prepareNotifications()
  if (!ok) return
  await Notifications.scheduleNotificationAsync({
    content: { title, body },
    trigger: Platform.OS === 'android' ? { channelId: 'payments' } : null,
  })
}
