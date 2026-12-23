// Serverless proxy for the TypeSafe (Jev) API, so the key never reaches the browser.
// Set TYPESAFE_API_KEY in the Vercel project's environment variables.
//
// Public demo, so there are caps: one visitor cannot spend more than a few cents, and the
// function stops answering once the instance has spent its budget. Both are best effort,
// since each serverless instance counts on its own.

const ENDPOINT = 'https://api.typesafe.ai/v1/systemone'
const PER_IP_PER_MIN = 600 // a lap is roughly 500 decisions
const INSTANCE_BUDGET = 40000 // decisions per warm instance, about $1.70 at $42/billion tokens

const hits = new Map() // ip -> { count, resetAt }
let spent = 0

function allowed(ip) {
  const now = Date.now()
  const h = hits.get(ip)
  if (!h || now > h.resetAt) {
    hits.set(ip, { count: 1, resetAt: now + 60000 })
    return true
  }
  h.count += 1
  return h.count <= PER_IP_PER_MIN
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' })
  if (!process.env.TYPESAFE_API_KEY) return res.status(500).json({ error: 'server is missing its API key' })

  const ip = req.headers['x-forwarded-for']?.split(',')[0]?.trim() || 'unknown'
  if (!allowed(ip)) return res.status(429).json({ error: 'slow down, one lap a minute' })
  if (spent > INSTANCE_BUDGET) return res.status(429).json({ error: 'demo budget spent for now' })

  const t0 = Date.now()
  try {
    const r = await fetch(ENDPOINT, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${process.env.TYPESAFE_API_KEY}`,
        'content-type': 'application/json',
      },
      body: typeof req.body === 'string' ? req.body : JSON.stringify(req.body),
    })
    const data = await r.json()
    spent += 1
    return res.status(r.status).json({ ...data, _ms: Date.now() - t0 })
  } catch (e) {
    return res.status(502).json({ error: String(e?.message || e), _ms: Date.now() - t0 })
  }
}
