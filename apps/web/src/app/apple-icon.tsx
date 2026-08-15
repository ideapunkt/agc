import { ImageResponse } from 'next/og'

export const size = { width: 180, height: 180 }
export const contentType = 'image/png'

/** Apple touch icon: mismo ON / AIR en rojo. */
export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          background: '#d63d2f',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          color: '#ffffff',
          fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
          fontWeight: 800,
          fontSize: 56,
          lineHeight: 1.05,
          letterSpacing: '0.14em',
        }}
      >
        <div style={{ display: 'flex' }}>ON</div>
        <div style={{ display: 'flex' }}>AIR</div>
      </div>
    ),
    { ...size },
  )
}
