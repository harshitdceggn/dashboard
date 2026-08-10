import pino from 'pino';
import { env } from '../config/env.js';

// Structured JSON logs in production (so they're queryable in whatever log
// aggregator sits in front - CloudWatch/Datadog/Loki), pretty-printed in dev.
export const logger = pino({
  level: env.NODE_ENV === 'production' ? 'info' : 'debug',
  transport:
    env.NODE_ENV === 'production'
      ? undefined
      : {
          target: 'pino-pretty',
          options: { colorize: true, translateTime: 'HH:MM:ss', ignore: 'pid,hostname' },
        },
  redact: ['req.headers.authorization', 'password', 'passwordHash', 'refreshToken', 'accessToken'],
});
