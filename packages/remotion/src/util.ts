import { staticFile } from 'remotion'

export function displayUrl(url?: string) {
  return (url || '').replace(/^https?:\/\//i, '').replace(/\/+$/, '')
}

export function mediaSrc(src: string) {
  if (!src) return src
  if (/^https?:\/\//.test(src) || src.startsWith('/')) return src
  return staticFile(src)
}
