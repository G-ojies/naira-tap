// QR code drawn with plain Views, so no extra native module is needed.
import React, { useMemo } from 'react'
import { View } from 'react-native'
import QRCode from 'qrcode'

export function Qr({ value, size = 260 }: { value: string; size?: number }) {
  const matrix = useMemo(() => {
    const m = QRCode.create(value, { errorCorrectionLevel: 'M' }).modules
    const rows: boolean[][] = []
    for (let y = 0; y < m.size; y++) {
      const row: boolean[] = []
      for (let x = 0; x < m.size; x++) row.push(!!m.get(x, y))
      rows.push(row)
    }
    return rows
  }, [value])
  const margin = 3
  const cell = Math.max(2, Math.floor(size / (matrix.length + margin * 2)))
  return (
    <View style={{ backgroundColor: '#fff', padding: cell * margin, borderRadius: 16, alignSelf: 'center' }}>
      {matrix.map((row, y) => (
        <View key={y} style={{ flexDirection: 'row' }}>
          {row.map((on, x) => (
            <View key={x} style={{ width: cell, height: cell, backgroundColor: on ? '#000' : '#fff' }} />
          ))}
        </View>
      ))}
    </View>
  )
}
