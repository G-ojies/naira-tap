import React, { PropsWithChildren } from 'react'
import { ActivityIndicator, Pressable, StyleProp, Text, View, ViewStyle } from 'react-native'
import { c } from '@/constants/theme'

export function Card({ children, style }: PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) {
  return (
    <View style={[{ backgroundColor: c.card, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: c.line, gap: 8 }, style]}>
      {children}
    </View>
  )
}

export function Button({
  title,
  onPress,
  disabled,
  busy,
  kind = 'primary',
}: {
  title: string
  onPress: () => void
  disabled?: boolean
  busy?: boolean
  kind?: 'primary' | 'secondary' | 'quiet'
}) {
  const off = disabled || busy
  const bg = kind === 'primary' ? (off ? '#9BB8AA' : c.green) : kind === 'secondary' ? c.card : 'transparent'
  const fg = kind === 'primary' ? '#fff' : c.green
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={off}
      style={({ pressed }) => ({
        backgroundColor: bg,
        borderRadius: 14,
        paddingVertical: kind === 'quiet' ? 10 : 16,
        paddingHorizontal: 18,
        alignItems: 'center',
        borderWidth: kind === 'secondary' ? 1.5 : 0,
        borderColor: c.green,
        opacity: pressed ? 0.85 : 1,
        flexDirection: 'row',
        justifyContent: 'center',
        gap: 8,
      })}
    >
      {busy ? <ActivityIndicator color={fg} /> : null}
      <Text style={{ color: kind === 'secondary' && off ? c.muted : fg, fontSize: 17, fontWeight: '700' }}>{title}</Text>
    </Pressable>
  )
}

export function Notice({ tone, title, children }: PropsWithChildren<{ tone: 'ok' | 'bad' | 'warn'; title?: string }>) {
  const bg = tone === 'ok' ? c.greenSoft : tone === 'bad' ? c.redSoft : c.amberSoft
  const fg = tone === 'ok' ? c.green : tone === 'bad' ? c.red : c.amber
  return (
    <View style={{ backgroundColor: bg, borderRadius: 12, padding: 12, gap: 4 }}>
      {title ? <Text style={{ color: fg, fontWeight: '700' }}>{title}</Text> : null}
      <Text style={{ color: c.ink }}>{children}</Text>
    </View>
  )
}

export function Label({ children }: PropsWithChildren) {
  return <Text style={{ color: c.muted, fontSize: 13, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.5 }}>{children}</Text>
}
