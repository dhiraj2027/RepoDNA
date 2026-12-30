import express from 'express'
import { rateLimit } from 'express-rate-limit'
import pino from 'pino'
import { ZodError } from 'zod'
export const log = pino({ level: process.env.NODE_ENV === 'test' ? 'silent' : 'info' })
export function problem(status, message) {
  return Object.assign(new Error(message), { status, publicMessage: message })
}
export function createApp(routes = express.Router()) {
  const app = express()
  const allowedOrigins = new Set(
    (process.env.REPODNA_E2E === '1' ? [5174, 4311] : [5173, 4310]).flatMap((port) => [
      'http://localhost:' + port,
      'http://127.0.0.1:' + port,
    ]),
  )
  app.disable('x-powered-by')
  app.use((req, res, next) => {
    res.on('finish', () =>
      log.info({ method: req.method, status: res.statusCode, route: req.route?.path }),
    )
    const origin = req.get('origin')
    if (
      !/^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(req.get('host') || '') ||
      (origin && !allowedOrigins.has(origin)) ||
      req.get('sec-fetch-site') === 'cross-site'
    )
      return next(problem(403, 'Local requests only'))
    res.set('Cache-Control', 'no-store')
    next()
  })
  app.use(
    rateLimit({
      windowMs: 60000,
      limit: Number(process.env.RATE_LIMIT || 300),
      message: { error: 'Too many requests. Try again shortly.' },
    }),
    express.json({ limit: '16kb' }),
  )
  app.get('/api/v1/health', (_req, res) => res.json({ status: 'ok' }))
  app.use('/api/v1', routes)
  app.use((_req, _res, next) => next(problem(404, 'Not found')))
  app.use((err, _req, res, _next) => {
    const status = err instanceof ZodError ? 400 : err.status || 500
    if (status >= 500) log.error({ type: err.name, status })
    res.status(status).json({
      error: err.publicMessage || (status < 500 ? 'Invalid request' : 'Server operation failed'),
    })
  })
  return app
}
