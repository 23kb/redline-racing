// Dev-server proxy for the TypeSafe (Jev) API.
// The key stays here, server-side. The browser only ever talks to /api/jev.
const ENDPOINT = 'https://api.typesafe.ai/v1/systemone'

export function jevProxy(apiKey) {
  return {
    name: 'jev-proxy',
    configureServer(server) {
      server.middlewares.use('/api/jev', (req, res) => {
        const send = (status, obj) => {
          res.statusCode = status
          res.setHeader('content-type', 'application/json')
          res.end(JSON.stringify(obj))
        }
        if (req.method !== 'POST') return send(405, { error: 'POST only' })
        if (!apiKey) return send(500, { error: 'TYPESAFE_API_KEY missing from .env' })

        let body = ''
        req.on('data', (c) => { body += c })
        req.on('end', async () => {
          const t0 = performance.now()
          try {
            const r = await fetch(ENDPOINT, {
              method: 'POST',
              headers: {
                authorization: `Bearer ${apiKey}`,
                'content-type': 'application/json',
              },
              body,
            })
            const text = await r.text()
            const ms = Math.round(performance.now() - t0)
            let parsed
            try { parsed = JSON.parse(text) } catch { parsed = { error: text.slice(0, 300) } }
            send(r.status, { ...parsed, _ms: ms })
          } catch (e) {
            send(502, { error: String(e && e.message ? e.message : e), _ms: Math.round(performance.now() - t0) })
          }
        })
      })
    },
  }
}
