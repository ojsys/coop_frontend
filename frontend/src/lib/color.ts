/** White or ink text, whichever reads on the society's colour. */
export function readableOn(hex: string): 'light' | 'dark' {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return 'light'
  const n = parseInt(m[1], 16)
  const channel = (c: number) => {
    const v = c / 255
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  }
  const lum = 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255)
  return lum > 0.4 ? 'dark' : 'light'
}
