import { Router } from 'express'
import { env } from '../config/env.js'
import { uploadImageBuffer } from '../lib/cloudinaryUpload.js'
import { requireAuthUser, verifyFirebaseToken } from '../middleware/auth.js'
import { avatarUpload, requireImageFile } from '../middleware/upload.js'

export const avatarRouter = Router()

// Thứ tự: token (401) → multer 5MB (400) → magic bytes (400) → upload Cloudinary.
avatarRouter.post('/', verifyFirebaseToken, avatarUpload, async (req, res) => {
  const user = requireAuthUser(req)
  const image = requireImageFile(req.file)

  const uploaded = await uploadImageBuffer({
    buffer: image.buffer,
    mimeType: image.mimeType,
    folder: `${env.CLOUDINARY_UPLOAD_FOLDER}/avatars`,
    publicId: user.uid,
  })

  res.status(201).json({ avatarUrl: uploaded.secureUrl, mimeType: image.mimeType, size: image.size })
})
