
export function populateCharacter(query) {
    return query.populate([
        'perks',
        'effects',
        'entities',
        { path: 'entities', populate: ['effects'] }
    ]);
}

export function populateEnemy(query) {
    return query.populate([
        'perks',
        'effects',
        'entities',
        { path: 'entities', populate: ['effects'] }
    ]);
}

export function populateSessionCharacters(query){
    return query.populate([
        {
            path: 'characters',
            select: 'name image level experience experienceToLevelUp health'
        }
    ])
}

// Lightweight roster projection, same intent as populateSessionCharacters -
// notes/perks/entities/characteristics never leave the server for this path;
// health itself is still selected here but the controller strips it down to
// empty afterwards when an enemy's healthVisible is false (a static .select
// can't make that call per-document).
export function populateSessionEnemies(query) {
    return query.populate([
        {
            path: 'enemies',
            select: 'name image health healthVisible'
        }
    ])
}

export function populateSessionEntitiesAndPerks(query){
    return query.populate([
        'entities',
        'perks',
        { path: 'entities', populate: ['effects'] },
    ])
}

export function populateSession(query) {
    return query.populate([
        'characters',
        'enemies',
        'entities',
        'perks',
        'effects',
        'perks',
        { path: 'characters', populate: ['entities', 'perks', 'effects', { path: 'entities', populate: ['effects'] }] },
        { path: 'enemies', populate: ['entities', 'perks', 'effects', { path: 'entities', populate: ['effects'] }] },
        { path: 'entities', populate: ['effects'] },
    ])
}

export function populateEntity(query) {
    return query.populate([
        'effects'
    ])
}