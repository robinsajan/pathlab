const backend = process.env.RAILWAY_API_ORIGIN?.replace(/\/$/, '')
if (backend && !/^https:\/\/[a-z0-9.-]+$/i.test(backend)) {
  throw new Error('RAILWAY_API_ORIGIN must be an HTTPS origin without a path')
}
export default {
  outputFileTracingRoot: process.cwd(),
  experimental: {cpus: 2},
  ...(backend ? {
    async rewrites() {
      return [{source: '/api', destination: backend + '/api'}]
    }
  } : {output: 'export'})
}
