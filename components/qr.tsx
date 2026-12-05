// QR code rendered as one SVG image (expo-image), so the phone draws a single view.
import React, { memo, useMemo } from 'react'
import { View } from 'react-native'
import { Image } from 'expo-image'
import QRCode from 'qrcode'
import { Buffer } from 'buffer'

function QrInner({ value, size = 300 }: { value: string; size?: number }) {
  const uri = useMemo(() => {
    const m = QRCode.create(value, { errorCorrectionLevel: 'M' }).modules
    let path = ''
    for (let y = 0; y < m.size; y++) {
      let x = 0
      while (x < m.size) {
        if (m.get(x, y)) {
          const start = x
          while (x < m.size && m.get(x, y)) x++
          path += `M${start} ${y}h${x - start}v1h-${x - start}z`
        } else x++
      }
    }
    const q = 3
    const n = m.size + q * 2
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-${q} -${q} ${n} ${n}" shape-rendering="crispEdges"><rect x="-${q}" y="-${q}" width="${n}" height="${n}" fill="#fff"/><path d="${path}" fill="#000"/></svg>`
    return `data:image/svg+xml;base64,${Buffer.from(svg, 'utf8').toString('base64')}`
  }, [value])
  return (
    <View style={{ backgroundColor: '#fff', borderRadius: 16, padding: 8, alignSelf: 'center' }}>
      <Image source={{ uri }} style={{ width: size, height: size }} contentFit="contain" />
    </View>
  )
}

export const Qr = memo(QrInner)
