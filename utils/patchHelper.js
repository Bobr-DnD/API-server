const PATH_PATTERN = /^\/([^/]+)$/
const OBJECT_ID_PATTERN = /^[0-9a-fA-F]{24}$/

// Every array-of-subdocuments schema in this app (loadouts, health,
// characteristics, ...) only ever exposes an `id` virtual read off the real
// Mongoose `_id` - there's no client-settable identity field - so a client
// can only ever send plain objects carrying `id`, never `_id`. Replacing the
// whole array with those plain objects made Mongoose mint a brand new _id
// for every entry every single time (it has no `_id` to match against), even
// for entries that didn't change - silently breaking any client-side state
// that tracked one by id across edits (e.g. a loadout profile tab staying
// selected). Renaming a valid-looking id back to _id lets Mongoose recognize
// and preserve the existing subdocument instead; a genuinely new entry (a
// client-generated crypto.randomUUID(), not a 24-hex ObjectId) is left alone
// and still gets a real _id minted as before.
function preserveSubdocumentIds(value) {
    if (!Array.isArray(value)) return value
    return value.map(entry => {
        if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return entry
        if (typeof entry.id !== 'string' || !OBJECT_ID_PATTERN.test(entry.id)) return entry
        const { id, ...rest } = entry
        return { ...rest, _id: id }
    })
}

export function applyPatchOps(ops) {
    if (!Array.isArray(ops) || ops.length === 0) {
        return { error: 'Patch must include at least one operation' }
    }

    const result = {}

    for (const entry of ops) {
        const { op, path, value } = entry ?? {}

        if (op !== 'replace') {
            return { error: `Unsupported patch operation: ${op}` }
        }

        const match = PATH_PATTERN.exec(path ?? '')
        if (!match) {
            return { error: `Unsupported patch path: ${path}` }
        }

        result[match[1]] = preserveSubdocumentIds(value)

    }

    return { data: result }
}
