import { ImageResponse } from 'next/og'

export const size = { width: 64, height: 64 }
export const contentType = 'image/png'

/** Favicon: cuadro rojo ON / AIR (estilo broadcast). */
export default function Icon() {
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
          gap: 0,
          color: '#ffffff',
          fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
          fontWeight: 800,
          fontSize: 20,
          lineHeight: 1.05,
          letterSpacing: '0.12em',
        }}
      >
        <div style={{ display: 'flex', marginBottom: -1 }}>ON</div>
        <div style={{ display: 'flex' }}>AIR</div>
      </div>
    ),
    { ...size },
  )
}
