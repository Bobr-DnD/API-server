import Session from '../schemas/sessionSchema.js'
import Character from '../schemas/characterSchema.js'
import Enemy from '../schemas/enemySchema.js'
import Entity from '../schemas/entitySchema.js'
import Fight from '../schemas/fightSchema.js'

const LOADOUT_FIELDS = {
    entities: 'itemsIds',
    perks: 'perksIds'
}

export async function clearDeletedReferences(id, field) {
    await Session.updateMany(
        { [field]: id },
        { $pull: { [field]: id } }
    )

    const loadoutField = LOADOUT_FIELDS[field]
    const pull = { [field]: id }
    const or = [{ [field]: id }]

    if (loadoutField) {
        pull[`loadouts.$[].${loadoutField}`] = id
        or.push({ [`loadouts.${loadoutField}`]: id })
    }

    await Character.updateMany({ $or: or }, { $pull: pull })
    await Enemy.updateMany({ [field]: id }, { $pull: { [field]: id } })
}

export async function clearDeletedEffectFromEntities(effectId) {
    await Entity.updateMany(
        { effects: effectId },
        { $pull: { effects: effectId } }
    )
}

// Called when a Character is deleted - a dangling participant entry would
// otherwise keep referencing a Character document that no longer exists.
export async function clearDeletedCharacterFromFights(characterId) {
    await Fight.updateMany(
        { 'participants.character': characterId },
        { $pull: { participants: { character: characterId } } }
    )
}

// Same idea for a deleted Enemy - drop its entry from any fight's board.
export async function clearDeletedEnemyFromFights(enemyId) {
    await Fight.updateMany(
        { 'enemies.enemy': enemyId },
        { $pull: { enemies: { enemy: enemyId } } }
    )
}
