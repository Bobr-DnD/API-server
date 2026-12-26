import Session from '../schemas/sessionSchema.js'
import { toObjectId, preserveSubdocIds } from '../utils/IDConverter.js'
import { populateSession, populateSessionCharacters, populateSessionEntitiesAndPerks } from '../utils/entityPopulator.js';
import { sortByTwoFields, sortPerksByTwoFields } from '../utils/filtration.js';
import { updateCharacterSessionCharacteristic, updateCharacterSessionCurrency } from '../utils/characterHelper.js';
import { applyPatchOps } from '../utils/patchHelper.js';
import { toPlayerEnemy } from '../utils/enemyFiltration.js';

export const getSessions = async (request, response) => {
    const sessions = await Session.find();
    return response.code(200).send(sessions)
}

export const getSessionNamesAndImages = async (request, response) => {
    const sessions = await Session.find().select('name image');
    return response.code(200).send(sessions)
}

export const getSessionById = async (request, response) => {

    const objectId = toObjectId(request.params.id, response)

    const session = await populateSession(
        Session.findById(objectId)
    ).exec();

    if (!session) {
        return response.code(404).send({ error: `Session with ID ${objectId} not found` })
    }

    SortAndTransform(session)

    // The same single endpoint serves admins and players alike - an enemy's
    // notes and (when hidden) health only ever get stripped here, not by a
    // separate role-specific route, so every page load/refresh respects it
    // the same way the live socket broadcast already does.
    if (request.auth.role !== 'admin') {
        const payload = session.toObject({ virtuals: true })
        payload.enemies = payload.enemies.map(toPlayerEnemy)
        return response.code(200).send(payload)
    }

    return response.code(200).send(session)
}

export const getPlainSessionWithPlainCharacters = async (request, response) => {

    const objectId = toObjectId(request.params.id, response)

    const session = await populateSessionCharacters(
        Session.findById(objectId).select('characters')
    ).exec();

    if (!session) {
        return response.code(404).send({ error: `Session with ID ${objectId} not found` })
    }

    return response.code(200).send(session)
}

export const getPlainSessionWithEntitiesAndEffects = async (request, response) => {
    const objectId = toObjectId(request.params.id, response)

    const session = await populateSessionEntitiesAndPerks(
        Session.findById(objectId).select('entities perks entityTypes')
    ).exec();

    if (!session) {
        return response.code(404).send({ error: `Session with ID ${objectId} not found` })
    }

    return response.code(200).send(session)
}

export const createSession = async (request, response) => {

    const session_data = request.body

    const session = await Session.create(session_data)
    if (!session) {
        return response.code(404).send({ error: 'Can`t create session' })
    }

    const { password, adminPassword, ...safeSession } = session.toObject()
    return response.code(201).send(safeSession)
}

const SUBDOC_ARRAY_FIELDS = ['entityTypes', 'currencyTypes', 'characteristicsList', 'perkTypes', 'customFields', 'sharedFields', 'fightStatuses', 'chapters']

export const updateSession = async (request, response) => {

    const objectId = toObjectId(request.params.id, response)

    const { data: session_data, error } = applyPatchOps(request.body?.ops)
    if (error) {
        return response.code(400).send({ error })
    }

    const existingSession = await Session.findById(objectId)
    if (!existingSession) {
        return response.code(404).send({ error: `Session with ID ${objectId} not found` })
    }

    for (const field of SUBDOC_ARRAY_FIELDS) {
        if (session_data[field]) {
            session_data[field] = preserveSubdocIds(existingSession[field], session_data[field])
        }
    }

    const session = await populateSession(
        Session.findByIdAndUpdate(objectId, session_data, { new: true, runValidators: true })
    ).exec();

    if (!session) {
        return response.code(404).send({ error: `Sesdion with ID ${objectId} not found` })
    }

    if (session.characters.length > 0) {
        await updateCharacterSessionCharacteristic(session.characters, session.characteristicsList)
        await updateCharacterSessionCurrency(session.characters, session.currencyTypes)
    }

    SortAndTransform(session)

    return response.code(200).send(session)
}

export const deleteSession = async (request, response) => {
    const objectId = toObjectId(request.params.id, response)

    const session = await Session.findByIdAndDelete(objectId)
    if (!session) {
        return response.code(404).send({ error: `Session with ID ${objectId} not found` })
    }

    return response.code(200).send({ status: 'Success' })
}

const ROLE_TO_FIELD = {
    admin: 'adminPassword',
    user: 'password'
}

export const login = async (request, response) => {
    const objectId = toObjectId(request.params.id, response)
    const { password, role } = request.body
    const field = ROLE_TO_FIELD[role]

    if (!field) {
        return response.code(400).send({ error: `Invalid role: ${role}` })
    }

    const session = await Session.findById(objectId).select(`+${field}`)

    if (!session) {
        return response.code(404).send({ error: `Session with ID ${objectId} not found` })
    }

    const match = await session.comparePassword(password, field)

    if (!match) {
        return response.code(402).send({ success: false, error: 'Invalid credentials' })
    }

    const token = request.server.signSessionToken({ sessionId: objectId.toString(), role })

    return response.code(200).send({ success: true, message: 'Login successful', token, role })
}

export const changePassword = async (request, response) => {
    const objectId = toObjectId(request.params.id, response)
    const { password, passwordNew, field = 'password' } = request.body

    if (field !== 'password' && field !== 'adminPassword') {
        return response.code(400).send({ error: `Invalid field: ${field}` })
    }

    const session = await Session.findById(objectId).select(`+${field}`)

    if (!session) {
        return response.code(404).send({ error: `Session with ID ${objectId} not found` })
    }

    const match = await session.comparePassword(password, field)

    if (!match) {
        return response.code(400).send({ success: false, error: 'Password wrong' })
    }

    session[field] = passwordNew

    await Session.findByIdAndUpdate(objectId, session, { new: true, runValidators: true })

    return response.code(200).send({ success: true, message: 'Password changed' })
}

export const addItem = async (opts, response) => {
    let session = await Session.findById(opts.sessionId)

    if (!session) {
        return response.code(404).send({ error: `Session with ID ${opts.sessionId} not found` })
    }

    session[opts.field].push(opts.id)
    session = await Session.findByIdAndUpdate(opts.sessionId, session, { new: true, runValidators: true })

}

export const removeItem = async (opts) => {
    let session = await Session.findById(opts.sessionId)

    if (!session) {
        return response.code(404).send({ error: `Session with ID ${opts.sessionId} not found` })
    }

    const index = session[opts.field].findIndex(entity => String(entity) === opts.id)
    if (index !== -1) session[opts.field].splice(index, 1)
    session = await Session.findByIdAndUpdate(opts.sessionId, session, { new: true, runValidators: true })
}

function SortAndTransform(session) {

    sortByTwoFields(session.entities, 'type', 'name')
    sortPerksByTwoFields(session.perks, 'name', 'name')

    session.characters.map(ch => {
        sortPerksByTwoFields(ch.perks, 'name', 'name')
        sortByTwoFields(ch.entities, 'type', 'name')
    })
}