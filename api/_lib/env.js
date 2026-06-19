export function requireEnv(names, env = process.env) {
  const missing = names.filter(name => !String(env[name] || '').trim())
  if (missing.length > 0) {
    throw new Error(`Missing required environment variables: ${missing.join(', ')}`)
  }
  return Object.fromEntries(names.map(name => [name, env[name]]))
}
