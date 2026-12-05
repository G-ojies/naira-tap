import React, { useRef, useState } from 'react'
import { Text, TextInput, View } from 'react-native'
import { router } from 'expo-router'
import * as Haptics from 'expo-haptics'
import { CameraView, useCameraPermissions } from 'expo-camera'
import { c } from '@/constants/theme'
import { stashLink } from '@/lib/handoff'
import { Button, Notice } from '@/components/ui'
import { parseRequestUrl } from '@/lib/solana-pay'
import { formatError } from '@/utils/format-error'

export default function Scan() {
  const [permission, requestPermission] = useCameraPermissions()
  const [error, setError] = useState<string | null>(null)
  const [pasted, setPasted] = useState('')
  const handled = useRef(false)

  function open(data: string) {
    try {
      parseRequestUrl(data)
      handled.current = true
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      router.replace({ pathname: '/pay', params: { link: stashLink(data) } })
    } catch (e) {
      setError(formatError(e))
    }
  }

  return (
    <View style={{ flex: 1, padding: 16, gap: 14 }}>
      {!permission ? null : permission.granted ? (
        <View style={{ height: 380, borderRadius: 20, overflow: 'hidden', backgroundColor: '#000' }}>
          <CameraView
            style={{ flex: 1 }}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
            onBarcodeScanned={({ data }) => {
              if (handled.current) return
              if (!data.startsWith('solana:')) return setError('That QR code is not a Solana Pay code.')
              open(data)
            }}
          />
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: 60,
              left: 50,
              right: 50,
              bottom: 60,
              borderWidth: 3,
              borderColor: '#fff',
              borderRadius: 20,
            }}
          />
        </View>
      ) : (
        <View style={{ gap: 10 }}>
          <Text style={{ color: c.ink }}>Naira Tap needs the camera to read the shop’s payment code.</Text>
          <Button title="Allow camera" onPress={requestPermission} />
        </View>
      )}
      <Text style={{ color: c.muted, textAlign: 'center' }}>Point the camera at the shop’s Naira Tap code.</Text>
      {error ? <Notice tone="bad">{error}</Notice> : null}
      <TextInput
        value={pasted}
        onChangeText={setPasted}
        placeholder="Or paste a solana: payment link"
        autoCapitalize="none"
        autoCorrect={false}
        style={{ borderWidth: 1, borderColor: c.line, borderRadius: 12, padding: 12, backgroundColor: c.card, color: c.ink }}
      />
      {pasted ? <Button kind="secondary" title="Open link" onPress={() => open(pasted.trim())} /> : null}
    </View>
  )
}
