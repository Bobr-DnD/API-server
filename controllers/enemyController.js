import Enemy from '../schemas/enemySchema.js'
import Session from '../schemas/sessionSchema.js'
import { addItem, removeItem } from './sessionController.js'
import { toObjectId } from '../utils/IDConverter.js'
import { addId, toSessionCharacteristics } from '../utils/characterHelper.js'
import { populateEnemy } from '../utils/entityPopulator.js'
import { sortByTwoFields, sortPerksByTwoFields } from '../utils/filtration.js'
import { applyPatchOps } from '../utils/patchHelper.js'

export const getEnemies = async (request, response) => {
    const enemies = await Enemy.find({ session: request.auth.sessionId });
    return response.code(200).send(enemies)
}

export const getEnemyById = async (request, response) => {
    const objectId = toObjectId(request.params.id, response)

    const enemy = await populateEnemy(
        Enemy.findById(objectId)
    ).exec();

    if (!enemy) {
        return response.code(404).send({ error: `Enemy with ID ${objectId} not found` })
    }

    if (enemy.session.toString() !== request.auth.sessionId) {
        return response.code(403).send({ error: 'Enemy does not belong to this session' })
    }

    sortFields(enemy)

    return response.code(200).send(enemy)
}

export const createEnemy = async (request, response) => {

    const enemy_data = request.body

    if (enemy_data.session !== request.auth.sessionId) {
        return response.code(403).send({ error: 'Cannot create an enemy in another session' })
    }

    const session = await Session.findById(enemy_data.session)

    if (enemy_data.health) enemy_data.health.forEach(h => addId(h))

    if (enemy_data.characteristics) {
        enemy_data.characteristics = toSessionCharacteristics(enemy_data.characteristics, session.characteristicsList)
    }

    const enemy = await Enemy.create(enemy_data)
    if (!enemy) {
        return response.code(404).send({ error: 'Can`t create enemy' })
    }
    await addItem({ sessionId: enemy_data.session, id: enemy.id, field: 'enemies' }, response)

    return response.code(201).send(enemy)
}

export const updateEnemy = async (request, response) => {

    const objectId = toObjectId(request.params.id, response)

    const existingEnemy = await Enemy.findById(objectId).select('session')
    if (!existingEnemy) {
        return response.code(404).send({ error: `Enemy with ID ${objectId} not found` })
    }
    if (existingEnemy.session.toString() !== request.auth.sessionId) {
        return response.code(403).send({ error: 'Enemy does not belong to this session' })
    }

    const { data: enemy_data, error } = applyPatchOps(request.body?.ops)
    if (error) {
        return response.code(400).send({ error })
    }

    const enemy = await populateEnemy(
        Enemy.findByIdAndUpdate(objectId, enemy_data, { new: true, runValidators: true })
    ).exec();

    if (!enemy) {
        return response.code(404).send({ error: `Enemy with ID ${objectId} not found` })
    }

    sortFields(enemy)

    return response.code(200).send(enemy)
}

export const deleteEnemy = async (request, response) => {
    const objectId = toObjectId(request.params.id, response)

    const existingEnemy = await Enemy.findById(objectId).select('session')
    if (!existingEnemy) {
        return response.code(404).send({ error: `Enemy with ID ${objectId} not found` })
    }
    if (existingEnemy.session.toString() !== request.auth.sessionId) {
        return response.code(403).send({ error: 'Enemy does not belong to this session' })
    }

    const enemy = await Enemy.findByIdAndDelete(objectId)

    // Any fight that already has this enemy keeps its own independent copy -
    // deleting the catalog template doesn't touch those at all.
    await removeItem({ sessionId: enemy.session, id: enemy.id, field: 'enemies' })
    return response.code(200).send({ status: 'Success', id: enemy.id })
}

function sortFields(enemy) {
    sortPerksByTwoFields(enemy.perks, 'name', 'name')
    sortByTwoFields(enemy.entities, 'type', 'name')
}
