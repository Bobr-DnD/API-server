import { getEnemies, getEnemyById, updateEnemy, deleteEnemy, createEnemy } from '../controllers/enemyController.js'

export default async function enemyRouter(fastify, opts) {
    fastify.get('/', { preHandler: fastify.authenticate }, getEnemies);
    fastify.get('/:id', { preHandler: fastify.authenticate }, getEnemyById);
    fastify.post('/', { preHandler: fastify.requireAdmin }, createEnemy);
    fastify.patch('/:id', { preHandler: fastify.requireAdmin }, updateEnemy);
    fastify.delete('/:id', { preHandler: fastify.requireAdmin }, deleteEnemy);
}
