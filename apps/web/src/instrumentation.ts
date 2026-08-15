export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { ensureEnv } = await import('./server/env')
    ensureEnv()
  }
}
