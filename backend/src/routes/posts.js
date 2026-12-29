import { Router } from 'express'
import {
  addPostComment,
  deletePostComment,
  listPosts,
  servePostPhoto,
  togglePostLike,
} from '../controllers/postController.js'
import { authenticate, authorize } from '../middleware/authenticate.js'
import { requireSameOrigin } from '../middleware/requireSameOrigin.js'

const router = Router()

router.use(authenticate, authorize('admin', 'supervisor', 'contractor', 'worker', 'student', 'faculty'))
router.get('/', listPosts)
router.get('/:postId/photos/:source/:filename', servePostPhoto)
router.post('/:postId/like', requireSameOrigin, togglePostLike)
router.post('/:postId/comments', requireSameOrigin, addPostComment)
router.delete('/:postId/comments/:commentId', requireSameOrigin, deletePostComment)

export default router
