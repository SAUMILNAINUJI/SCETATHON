import crypto from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import mongoose from 'mongoose'
import multer from 'multer'
import Post from '../models/Post.js'
import { cleaningUploadsDirectory, isSafePhotoFilename } from '../utils/cleaningUploads.js'
import { complaintUploadsDirectory, isSafeComplaintPhotoFilename } from '../utils/complaintUploads.js'

const currentDirectory = path.dirname(fileURLToPath(import.meta.url))
export const postUploadsDirectory = path.resolve(currentDirectory, '../../uploads/posts')

const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp'])
const MIME_EXT = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' }

export const postUploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 4 * 1024 * 1024, files: 6 },
  fileFilter: (req, file, cb) => {
    if (!ALLOWED_MIME.has(file.mimetype)) return cb(new Error('Only JPEG, PNG, or WebP photos are allowed.'))
    return cb(null, true)
  },
}).fields([
  { name: 'beforeFiles', maxCount: 3 },
  { name: 'afterFiles', maxCount: 3 },
])

export async function storeUploadedPostPhotos(files = []) {
  if (!files.length) return []
  await mkdir(postUploadsDirectory, { recursive: true })
  const stored = []
  for (const file of files) {
    const ext = MIME_EXT[file.mimetype] || '.png'
    const filename = `${crypto.randomUUID()}${ext}`
    await writeFile(path.join(postUploadsDirectory, filename), file.buffer, { flag: 'wx' })
    stored.push({
      source: 'post',
      filename,
      mimeType: file.mimetype,
      label: file.originalname?.slice(0, 80) || '',
    })
  }
  return stored
}

function serializePost(postDoc, userId) {
  const post = typeof postDoc.toObject === 'function' ? postDoc.toObject() : postDoc
  const uid = userId?.toString()
  const likes = post.likes || []
  const mapPhoto = (p) => ({
    ...p,
    url: `/posts/${post._id}/photos/${p.source}/${p.filename}`,
  })
  return {
    _id: post._id,
    id: post._id.toString(),
    title: post.title,
    description: post.description,
    locationLabel: post.locationLabel,
    blockName: post.blockName,
    resourceCode: post.resourceCode,
    teamLabel: post.teamLabel,
    highlightBadge: post.highlightBadge,
    completedAt: post.completedAt,
    createdAt: post.createdAt,
    complaint: post.complaint,
    resource: post.resource,
    publishedBy: post.publishedBy,
    beforePhotos: (post.beforePhotos || []).map(mapPhoto),
    afterPhotos: (post.afterPhotos || []).map(mapPhoto),
    likeCount: likes.length,
    likedByMe: Boolean(uid && likes.some((id) => id.toString() === uid)),
    commentCount: (post.comments || []).length,
    comments: (post.comments || []).map((c) => ({
      _id: c._id,
      text: c.text,
      createdAt: c.createdAt,
      author: c.author,
    })),
  }
}

export async function listPosts(req, res, next) {
  try {
    const posts = await Post.find()
      .populate('publishedBy', 'fullName role')
      .populate('comments.author', 'fullName role')
      .sort({ createdAt: -1 })
      .limit(100)
      .lean()
    return res.json({
      status: 'ok',
      posts: posts.map((post) => serializePost(post, req.user._id)),
    })
  } catch (error) {
    return next(error)
  }
}

export async function togglePostLike(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.postId)) {
      return res.status(400).json({ status: 'error', message: 'Invalid post ID.' })
    }
    const post = await Post.findById(req.params.postId).select('likes')
    if (!post) return res.status(404).json({ status: 'error', message: 'Post not found.' })
    const userId = req.user._id.toString()
    const alreadyLiked = post.likes.some((id) => id.toString() === userId)
    if (alreadyLiked) {
      post.likes = post.likes.filter((id) => id.toString() !== userId)
    } else {
      post.likes.push(req.user._id)
    }
    await post.save()
    return res.json({
      status: 'ok',
      likeCount: post.likes.length,
      likedByMe: !alreadyLiked,
    })
  } catch (error) {
    return next(error)
  }
}

export async function addPostComment(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.postId)) {
      return res.status(400).json({ status: 'error', message: 'Invalid post ID.' })
    }
    const text = typeof req.body.text === 'string' ? req.body.text.trim() : ''
    if (!text || text.length > 500) {
      return res.status(400).json({ status: 'error', message: 'Enter a comment between 1 and 500 characters.' })
    }
    const post = await Post.findById(req.params.postId)
    if (!post) return res.status(404).json({ status: 'error', message: 'Post not found.' })
    post.comments.push({ author: req.user._id, text })
    await post.save()
    await post.populate('comments.author', 'fullName role')
    const added = post.comments[post.comments.length - 1]
    return res.status(201).json({
      status: 'ok',
      comment: {
        _id: added._id,
        text: added.text,
        createdAt: added.createdAt,
        author: added.author,
      },
      commentCount: post.comments.length,
    })
  } catch (error) {
    return next(error)
  }
}

export async function deletePostComment(req, res, next) {
  try {
    const { postId, commentId } = req.params
    if (!mongoose.isValidObjectId(postId) || !mongoose.isValidObjectId(commentId)) {
      return res.status(400).json({ status: 'error', message: 'Invalid identifier.' })
    }
    const post = await Post.findById(postId)
    if (!post) return res.status(404).json({ status: 'error', message: 'Post not found.' })
    const comment = post.comments.id(commentId)
    if (!comment) return res.status(404).json({ status: 'error', message: 'Comment not found.' })
    const isOwner = comment.author.toString() === req.user._id.toString()
    const isStaff = ['admin', 'supervisor'].includes(req.user.role)
    if (!isOwner && !isStaff) {
      return res.status(403).json({ status: 'error', message: 'You can only delete your own comments.' })
    }
    comment.deleteOne()
    await post.save()
    return res.json({ status: 'ok', commentCount: post.comments.length })
  } catch (error) {
    return next(error)
  }
}

export async function servePostPhoto(req, res, next) {
  try {
    const { postId, source, filename } = req.params
    if (!mongoose.isValidObjectId(postId) || !['complaint', 'cleaning', 'post'].includes(source)) {
      return res.status(404).json({ status: 'error', message: 'Photo not found.' })
    }
    const safe = source === 'complaint'
      ? isSafeComplaintPhotoFilename(filename)
      : isSafePhotoFilename(filename)
    if (!safe) return res.status(404).json({ status: 'error', message: 'Photo not found.' })

    const post = await Post.findById(postId).select('beforePhotos afterPhotos').lean()
    if (!post) return res.status(404).json({ status: 'error', message: 'Photo not found.' })
    const match = [...(post.beforePhotos || []), ...(post.afterPhotos || [])].find(
      (p) => p.source === source && p.filename === filename,
    )
    if (!match) return res.status(404).json({ status: 'error', message: 'Photo not found.' })

    const baseDir = source === 'complaint'
      ? complaintUploadsDirectory
      : source === 'cleaning'
        ? cleaningUploadsDirectory
        : postUploadsDirectory
    res.set('Cache-Control', 'private, max-age=300')
    res.type(match.mimeType)
    return res.send(await readFile(path.join(baseDir, filename)))
  } catch (error) {
    if (error.code === 'ENOENT') return res.status(404).json({ status: 'error', message: 'Photo not found.' })
    return next(error)
  }
}
