import { bucket } from "../plugins/firebase.js";
import path from "path";
import { randomUUID } from "crypto";
import { pipeline } from "node:stream/promises";

const folder = 'images'
const maxFileSize = 10 * 1024 * 1024;

export const uploadFile = async (request, response) => {

    const file = await request.file({ limits: { fileSize: maxFileSize } }).catch(() => null);

    const ext = path.extname(file.filename);
    const fileName = `${folder}/${Date.now()}-${Math.floor(Math.random() * 1e9)}${ext}`;
    const storageFile = bucket.file(fileName);

    const writeStream = storageFile.createWriteStream({
        metadata: {
            contentType: file.mimetype,
            metadata: {
                firebaseStorageDownloadTokens: randomUUID(),
            },
        },
        public: true,
    });

    // Streams the upload straight through to Firebase instead of buffering it
    // in process memory first (file.toBuffer() held the entire file in RAM -
    // fine on a real server, but this VM only has ~951MB total with the
    // gateway/API/WS processes already resident, so a few concurrent uploads
    // was enough to push it into swap). Memory use here stays at whatever
    // size the internal stream buffers are, regardless of the file's size.
    try {
        await pipeline(file.file, writeStream);
    } catch (error) {
        // The write may have partially landed in the bucket before the
        // stream errored - don't leave a corrupt/incomplete object behind.
        await storageFile.delete().catch(() => { });
        throw error;
    }

    if (file.file.truncated) {
        // Unlike toBuffer() (which throws FST_REQ_FILE_TOO_LARGE itself),
        // a streamed file silently stops at the fileSize limit instead of
        // erroring - busboy just marks it truncated, so this has to be
        // checked explicitly once the stream ends. The object already
        // written to the bucket is incomplete, so it's removed rather than
        // left behind as a corrupt file.
        await storageFile.delete().catch(() => { });
        const error = new Error('File is too large. Maximum allowed size is 3MB.');
        error.statusCode = 413;
        throw error;
    }

    const publicUrl = `https://storage.googleapis.com/${bucket.name}/${fileName}`;

    return response.code(200).send(publicUrl)
}

export const deleteFile = async (request, response) => {
    await bucket.file(`images/${request.params.fileName}`).delete();
    return response.code(200).send({ message: 'Success' })
}
