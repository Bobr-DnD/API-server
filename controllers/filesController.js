import { bucket } from "../plugins/firebase.js";
import path from "path";
import { randomUUID } from "crypto";

const folder = 'images'
const maxFileSize = 3 * 1024 * 1024;

export const uploadFile = async (request, response) => {

    const file = await request.file({ limits: { fileSize: maxFileSize } }).catch(() => null);

    const buffer = await file.toBuffer().catch((error) => {
        if (error.code === 'FST_REQ_FILE_TOO_LARGE') {
            error.statusCode = 413;
            error.message = 'File is too large. Maximum allowed size is 2MB.';
        }
        throw error;
    });

    const ext = path.extname(file.filename);
    const fileName = `${folder}/${Date.now()}-${Math.floor(Math.random() * 1e9)}${ext}`;
    const storageFile = bucket.file(fileName);


    await storageFile.save(buffer, {
        metadata: {
            contentType: file.mimetype,
            metadata: {
                firebaseStorageDownloadTokens: randomUUID(),
            },
        },
        public: true,
    });

    const publicUrl = `https://storage.googleapis.com/${bucket.name}/${fileName}`;

    return response.code(200).send(publicUrl)
}

export const deleteFile = async (request, response) => { 
    await bucket.file(`images/${request.params.fileName}`).delete();
    return response.code(200).send({ message: 'Success' })
}