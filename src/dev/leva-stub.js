// Production stand-in for leva. vite.config.js aliases 'leva' to this file when building
// for production, so the whole dev-tuning UI (panels + their deps) is shaken out of the
// shipped bundle and players can't open tuning panels. Dev mode keeps the real leva.
//
// Contract: useControls(...) returns each control's DECLARED DEFAULT VALUE, flattened
// across folders exactly like real leva (nested keys sit on the returned object).

function defaultsFrom(schema, out = {}) {
  for (const [key, v] of Object.entries(schema || {})) {
    if (v == null) continue
    if (v.type === 'FOLDER') defaultsFrom(v.schema, out)
    else if (typeof v === 'object' && 'value' in v) out[key] = v.value
    else out[key] = v // boolean / string / number shorthand
  }
  return out
}

export function folder(schema) {
  return { type: 'FOLDER', schema }
}

export function useControls(nameOrSchema, maybeSchema) {
  const schema = typeof nameOrSchema === 'string' ? maybeSchema : nameOrSchema
  return defaultsFrom(schema)
}

export function Leva() {
  return null
}

export default { Leva, folder, useControls }
