/**
 * Resume los montajes guardados en `render_metrics`.
 *
 *   npm run render:stats -w @agc/worker -- --days 7
 */
import { authAsSuperuser, createServiceClient, renderStats } from '@agc/shared'

const i = process.argv.indexOf('--days')
const days = Math.max(1, Number(i >= 0 ? process.argv[i + 1] : '7') || 7)

const pb = createServiceClient()
await authAsSuperuser(pb)
const stats = await renderStats(pb, days)

console.log(`Últimos ${days} días: ${stats.total} montajes`)
if (!stats.total) process.exit(0)
console.log(`  correctos ${stats.ok} · fallidos ${stats.failed}`)
console.log(`  fallback a ffmpeg ${stats.fallbacks} (${stats.fallbackRate} %) · con reintento ${stats.retried}`)
console.log(`  tiempo medio ${stats.avgSeconds} s · ${stats.secondsPerVideoSecond} s de render por s de video`)
console.log('  por motor · modo · orientación:')
for (const g of stats.groups) console.log(`    ${g.key}: ${g.total} montajes, ${g.avgSeconds} s de media, ${g.failed} fallidos`)
