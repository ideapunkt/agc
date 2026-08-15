# AGC

Plataforma multi-tenant de contenido generado: videos (stock / IA / real estate) y posts para redes. Misma arquitectura que news2video — Next.js web, worker Remotion, PocketBase, MCP remoto.

## Arranque local

```bash
cp .env.example .env.local
# rellenar: OPENROUTER, ELEVENLABS, PEXELS, PIXABAY

docker compose up pocketbase --build
npm install
npm run db:migrate
npm run dev:web
npm run dev:worker
# MCP (fase posterior): npm run dev:mcp
```

- Web: http://localhost:3000
- MCP: http://localhost:3333/mcp
- PocketBase admin: http://localhost:8090/_/

## Servicios

| Servicio | Función |
| --- | --- |
| `web` | Landing, login, panel, review guiado, player |
| `worker` | Pipelines por `kind` → TTS → Remotion / stills |
| `mcp` | Streamable HTTP con API key (`agc_…`) |
| `pocketbase` | Auth, cola, archivos, cuotas |

Las migraciones se aplican a mano (`npm run db:migrate`).

## Kinds

1. **stock_video** — prompt → guión → stock → voz → render + música
2. **real_estate** — fotos + ficha → orden → copy → slideshow
3. **social_post** — single/carousel por red
4. **ai_video** — escenas imagen → video IA → voz → render
