'use client'

import { useState } from 'react'

const CLIENTS = [
  { id: 'claude', label: 'Claude' },
  { id: 'chatgpt', label: 'ChatGPT' },
  { id: 'gemini', label: 'Gemini' },
  { id: 'hermes', label: 'Hermes' },
  { id: 'openclaw', label: 'OpenClaw' },
  { id: 'cursor', label: 'Cursor' },
  { id: 'otros', label: 'Otros' },
] as const

type ClientId = (typeof CLIENTS)[number]['id']

export function McpSetup({ mcpUrl }: { mcpUrl: string }) {
  const [active, setActive] = useState<ClientId>('claude')

  return (
    <section id="setup" className="border-t border-line">
      <div className="mx-auto max-w-6xl px-6 py-16">
        <p className="font-mono text-xs tracking-[0.2em] text-accent uppercase">Configuración MCP</p>
        <h2 className="mt-3 max-w-2xl text-3xl font-semibold tracking-tight text-balance">
          El servidor es remoto. Pegás la URL y tu API key. No hay proceso local que arrancar.
        </h2>
        <p className="mt-4 max-w-2xl text-muted">
          Endpoint: <code className="font-mono text-ink">{mcpUrl}/mcp</code>. Autenticación:{' '}
          <code className="font-mono text-ink">Authorization: Bearer agc_…</code>. Usá{' '}
          <code className="font-mono text-ink">create_stock_video</code> (o AI / real estate / social).
          El render tarda minutos; el agente debe llamar{' '}
          <code className="font-mono text-ink">get_job</code> hasta que existan las URLs.
        </p>
        <div className="mt-8 flex flex-wrap gap-2">
          {CLIENTS.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setActive(c.id)}
              className={`px-3 py-1.5 font-mono text-sm ${
                active === c.id ? 'bg-primary text-white' : 'border border-line text-muted hover:text-ink'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
        <div className="mt-6 border border-line bg-surface p-5">
          <ClientDoc id={active} mcpUrl={mcpUrl} />
        </div>
      </div>
    </section>
  )
}

function ClientDoc({ id, mcpUrl }: { id: ClientId; mcpUrl: string }) {
  const snippets: Record<ClientId, { title: string; note: string; code: string }> = {
    claude: {
      title: 'Claude.ai y Claude Desktop',
      note: 'En claude.ai: Settings → Connectors → Add custom connector, URL del MCP y header Authorization. En Desktop, si no acepta HTTP directo, usá mcp-remote como puente stdio.',
      code: `{
  "mcpServers": {
    "agc": {
      "command": "npx",
      "args": ["-y", "mcp-remote", "${mcpUrl}/mcp", "--header", "Authorization: Bearer agc_TU_CLAVE"]
    }
  }
}`,
    },
    chatgpt: {
      title: 'ChatGPT (conectores)',
      note: 'ChatGPT exige OAuth 2.1 con Dynamic Client Registration. El MVP autentica con API key, así que este canal queda para una fase posterior. Mientras tanto usá Claude, Gemini CLI, Hermes, OpenClaw o Cursor.',
      code: `// Aún no soportado en el MVP
// ChatGPT → Settings → Apps & Connectors pide OAuth, no Bearer.`,
    },
    gemini: {
      title: 'Gemini CLI',
      note: 'En ~/.gemini/settings.json (o .gemini/settings.json del proyecto).',
      code: `{
  "mcpServers": {
    "agc": {
      "httpUrl": "${mcpUrl}/mcp",
      "headers": {
        "Authorization": "Bearer agc_TU_CLAVE"
      }
    }
  }
}`,
    },
    hermes: {
      title: 'Hermes Agent',
      note: 'Desktop (Capabilities → MCP): pegá el JSON en mcp.json y Save. skip_preflight evita que un GET/HEAD de Cloudflare marque Error. CLI: el mismo bloque va en ~/.hermes/config.yaml bajo mcp_servers (YAML, sin el wrapper mcpServers).',
      code: `{
  "mcpServers": {
    "agc": {
      "url": "${mcpUrl}/mcp",
      "headers": {
        "Authorization": "Bearer agc_TU_CLAVE"
      },
      "timeout": 180,
      "connect_timeout": 60,
      "skip_preflight": true
    }
  }
}`,
    },
    openclaw: {
      title: 'OpenClaw',
      note: 'Registro con openclaw mcp set o a mano en ~/.openclaw/openclaw.json.',
      code: `{
  "mcp": {
    "servers": {
      "agc": {
        "url": "${mcpUrl}/mcp",
        "transport": "streamable-http",
        "headers": {
          "Authorization": "Bearer agc_TU_CLAVE"
        }
      }
    }
  }
}`,
    },
    cursor: {
      title: 'Cursor',
      note: 'Proyecto: .cursor/mcp.json. Usuario: ~/.cursor/mcp.json.',
      code: `{
  "mcpServers": {
    "agc": {
      "url": "${mcpUrl}/mcp",
      "headers": {
        "Authorization": "Bearer agc_TU_CLAVE"
      }
    }
  }
}`,
    },
    otros: {
      title: 'VS Code, Cline, Windsurf y el resto',
      note: 'Cualquier cliente con Streamable HTTP: URL + Bearer. stdio no aplica: este MCP vive en el servidor.',
      code: `{
  "agc": {
    "url": "${mcpUrl}/mcp",
    "transport": "streamable-http",
    "headers": {
      "Authorization": "Bearer agc_TU_CLAVE"
    }
  }
}`,
    },
  }

  const doc = snippets[id]
  return (
    <div>
      <h3 className="text-xl font-semibold">{doc.title}</h3>
      <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted">{doc.note}</p>
      <pre className="mt-4 overflow-x-auto bg-bg p-4 font-mono text-[13px] leading-relaxed text-ink">
        <code>{doc.code}</code>
      </pre>
    </div>
  )
}
