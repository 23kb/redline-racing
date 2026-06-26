// Generate engine + surface SFX via the ElevenLabs Sound Effects API. Edit JOBS + run.
import { readFileSync, writeFileSync, mkdirSync } from 'fs'

const env = readFileSync('.env', 'utf8')
const KEY = (env.match(/ELEVENLABS_API_KEY=(.+)/) || [])[1]?.trim()
if (!KEY) { console.error('No ELEVENLABS_API_KEY in .env'); process.exit(1) }
mkdirSync('public/audio', { recursive: true })

const URL = 'https://api.elevenlabs.io/v1/sound-generation?output_format=mp3_44100_128'

const JOBS = [
  {
    file: 'engine-low.mp3', loop: true, duration_seconds: 5, prompt_influence: 0.6,
    text: 'Modern Ferrari V8 twin-turbo road supercar engine cruising at steady medium RPM, deep low throaty burbling exhaust, rich smooth and refined, onboard, constant unchanging tone, seamless loop, not a racing car, no high-pitched whine, no music, no speech',
  },
  {
    file: 'engine-high.mp3', loop: true, duration_seconds: 5, prompt_influence: 0.6,
    text: 'Modern Ferrari V8 twin-turbo road supercar engine at high RPM under full throttle, deep powerful muscular exhaust roar, smooth and refined not screaming, constant steady tone, seamless loop, no music, no speech',
  },
  {
    file: 'dirt.mp3', loop: true, duration_seconds: 4, prompt_influence: 0.6,
    text: 'car tyres rolling fast over loose gravel and dry dirt, continuous crunchy gritty rumble of stones under the wheels, steady, seamless loop, no engine, no music, no speech',
  },
]

for (const job of JOBS) {
  const body = {
    text: job.text, model_id: 'eleven_text_to_sound_v2',
    loop: job.loop, duration_seconds: job.duration_seconds, prompt_influence: job.prompt_influence,
  }
  process.stdout.write(`generating ${job.file} ... `)
  const res = await fetch(URL, {
    method: 'POST', headers: { 'xi-api-key': KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) { console.log('FAILED', res.status, await res.text()); continue }
  writeFileSync(`public/audio/${job.file}`, Buffer.from(await res.arrayBuffer()))
  console.log('OK')
}
console.log('done.')
