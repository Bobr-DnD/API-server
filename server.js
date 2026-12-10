import Fastify from 'fastify'
import dotenv from 'dotenv'
import cors from '@fastify/cors'
import db from './plugins/mongoDB.js'
import multipart from '@fastify/multipart'
import errorHandler from './plugins/errorHandler.js'
import authPlugin from './plugins/auth.js'
import charactersRoute from './routes/characterRouter.js'
import enemyRouter from './routes/enemyRouter.js'
import sessionRouter from './routes/sessionRouter.js'
import commonRouter from './routes/commonRouter.js'
import filesRouter from './routes/filesRouter.js'
import logRouter from './routes/logRouter.js'
import fightRouter from './routes/fightRouter.js'
import mongoosePlugin from './plugins/mongoose.js'
import customLogger from './plugins/logger.js'
import importExportPlugin from './plugins/importExport/index.js'

dotenv.config({ path: './.env' })

const fastify = Fastify({
  logger: {
    level: 'info',
    transport: {
      target: 'pino-pretty',
      options: {
        colorize: true,
        translateTime: 'SYS:yyyy-mm-dd HH:MM:ss Z',
        ignore: 'pid,hostname,reqId,req,res,err,responseTime'
      }
    }
  },
  disableRequestLogging: true
})

process.on('uncaughtException', (error) => {
  fastify.log.error(error, 'uncaughtException - continuing, not exiting');
});

process.on('unhandledRejection', (reason) => {
  fastify.log.error(reason, 'unhandledRejection - continuing, not exiting');
});

const corsOrigins = process.env.CORS_ORIGIN_API
  ?.split(',')
  .map(o => o.trim())

await fastify.register(customLogger)
await fastify.register(cors, { origin: corsOrigins, credentials: true })
await fastify.register(db, { use_local: process.env.DB_LOCAL === 'true' })
await fastify.register(mongoosePlugin, { use_local: process.env.DB_LOCAL === 'true' })
await fastify.register(errorHandler)
await fastify.register(authPlugin)

await fastify.register(multipart, {
  limits: { fileSize: 10 * 1024 * 1024 }
});

// Register routes
fastify.register(charactersRoute, { prefix: '/character' })
fastify.register(enemyRouter, { prefix: '/enemy' })
fastify.register(sessionRouter, { prefix: '/session' })

fastify.register(commonRouter, { prefix: '/entity', model: 'Entity', collection: 'entities' })
fastify.register(commonRouter, { prefix: '/effect', model: 'Effect', collection: 'effects' })
fastify.register(commonRouter, { prefix: '/perk', model: 'Perk', collection: 'perks' })
fastify.register(filesRouter, { prefix: '/storage' })
fastify.register(importExportPlugin, { prefix: '/io' })
fastify.register(logRouter, { prefix: '/logs' })
fastify.register(fightRouter, { prefix: '/fight' })

fastify.get('/health', async (request, response) => {
        return response.code(200).send({ message: 'API server is running' });
    });

// Start server
const start = async () => {
  try {
    await fastify.listen({ port: process.env.API_PORT, host: '0.0.0.0' })
  } catch (err) {
    fastify.log.error(err)
    process.exit(1)
  }
}

start()
