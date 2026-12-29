import { useCallback, useEffect, useState } from 'react'
import {
  Calendar,
  Clock3,
  Heart,
  MapPin,
  MessageSquare,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react'
import { toast } from 'sonner'
import Badge from '../components/ui/Badge.jsx'
import Button from '../components/ui/Button.jsx'
import Card from '../components/ui/Card.jsx'
import TaskPhoto from '../components/tasks/TaskPhoto.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { api, getApiError } from '../lib/api.js'

function PostCard({ post, currentUser, onUpdated }) {
  const [commentsOpen, setCommentsOpen] = useState(false)
  const [commentText, setCommentText] = useState('')
  const [liking, setLiking] = useState(false)
  const [commenting, setCommenting] = useState(false)
  const [deletingId, setDeletingId] = useState('')

  async function toggleLike() {
    if (liking) return
    setLiking(true)
    try {
      const { data } = await api.post(`/posts/${post._id}/like`)
      onUpdated(post._id, (current) => ({
        ...current,
        likeCount: data.likeCount,
        likedByMe: data.likedByMe,
      }))
    } catch (error) {
      toast.error(getApiError(error))
    } finally {
      setLiking(false)
    }
  }

  async function submitComment(event) {
    event.preventDefault()
    const text = commentText.trim()
    if (!text || commenting) return
    setCommenting(true)
    try {
      const { data } = await api.post(`/posts/${post._id}/comments`, { text })
      onUpdated(post._id, (current) => ({
        ...current,
        comments: [...(current.comments || []), data.comment],
        commentCount: data.commentCount,
      }))
      setCommentText('')
      setCommentsOpen(true)
    } catch (error) {
      toast.error(getApiError(error))
    } finally {
      setCommenting(false)
    }
  }

  async function removeComment(commentId) {
    setDeletingId(commentId)
    try {
      const { data } = await api.delete(`/posts/${post._id}/comments/${commentId}`)
      onUpdated(post._id, (current) => ({
        ...current,
        comments: (current.comments || []).filter((c) => c._id !== commentId),
        commentCount: data.commentCount,
      }))
    } catch (error) {
      toast.error(getApiError(error))
    } finally {
      setDeletingId('')
    }
  }

  const canModerate = ['admin', 'supervisor'].includes(currentUser.role)
  const completedDate = new Date(post.completedAt || post.createdAt)

  return (
    <Card className="post-feed-card">
      <div className="post-card-head">
        <div className="post-card-title-wrap">
          <div className="post-card-badges">
            {post.blockName && <Badge tone="teal">{post.blockName}</Badge>}
            {post.resourceCode && <Badge tone="neutral">{post.resourceCode}</Badge>}
            {post.highlightBadge && <Badge tone="success">{post.highlightBadge}</Badge>}
          </div>
          <h2>{post.title}</h2>
          <div className="post-card-meta">
            {post.locationLabel && <span><MapPin size={13} /> {post.locationLabel}</span>}
            <span><Calendar size={13} /> {completedDate.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}</span>
            <span><Clock3 size={13} /> {completedDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
            {post.teamLabel && <span><Users size={13} /> {post.teamLabel}</span>}
          </div>
        </div>
      </div>

      <div className="post-compare-grid">
        <div className="post-photo-slot">
          <span className="post-photo-tag post-tag-before">Before ({post.beforePhotos?.length || 0})</span>
          {post.beforePhotos?.length > 0 ? (
            <div className="post-photo-thumbs">
              {post.beforePhotos.slice(0, 2).map((photo) => (
                <TaskPhoto
                  key={`${photo.source}-${photo.filename}`}
                  photo={{ ...photo, path: photo.url }}
                  label={`Before: ${post.title}`}
                />
              ))}
            </div>
          ) : (
            <div className="post-photo-empty">No before photo</div>
          )}
        </div>

        <div className="post-photo-slot">
          <span className="post-photo-tag post-tag-after">After ({post.afterPhotos?.length || 0})</span>
          {post.afterPhotos?.length > 0 ? (
            <div className="post-photo-thumbs">
              {post.afterPhotos.slice(0, 2).map((photo) => (
                <TaskPhoto
                  key={`${photo.source}-${photo.filename}`}
                  photo={{ ...photo, path: photo.url }}
                  label={`After: ${post.title}`}
                />
              ))}
            </div>
          ) : (
            <div className="post-photo-empty">No after photo</div>
          )}
        </div>
      </div>

      <p className="post-card-description">{post.description}</p>

      <div className="post-card-actions">
        <button
          type="button"
          className={`post-action-btn ${post.likedByMe ? 'post-action-liked' : ''}`}
          disabled={liking}
          onClick={toggleLike}
        >
          <Heart size={16} fill={post.likedByMe ? 'currentColor' : 'none'} />
          <span>{post.likeCount} {post.likeCount === 1 ? 'Like' : 'Likes'}</span>
        </button>

        <button
          type="button"
          className={`post-action-btn ${commentsOpen ? 'post-action-active' : ''}`}
          onClick={() => setCommentsOpen((open) => !open)}
        >
          <MessageSquare size={16} />
          <span>{post.commentCount} {post.commentCount === 1 ? 'Comment' : 'Comments'}</span>
        </button>

        <small className="post-published-by">
          Posted by {post.publishedBy?.fullName || 'Campus team'}
        </small>
      </div>

      {commentsOpen && (
        <div className="post-comments-section">
          {post.comments?.length > 0 ? (
            <ul className="post-comments-list">
              {post.comments.map((comment) => {
                const isOwn = comment.author?._id === currentUser.id
                return (
                  <li key={comment._id} className="post-comment-item">
                    <span className="post-comment-avatar">
                      {(comment.author?.fullName || 'U').slice(0, 1).toUpperCase()}
                    </span>
                    <div className="post-comment-body">
                      <div className="post-comment-head">
                        <b>{comment.author?.fullName || 'Campus user'}</b>
                        <span className="post-comment-role">{comment.author?.role || 'member'}</span>
                        <time>{new Date(comment.createdAt).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</time>
                      </div>
                      <p>{comment.text}</p>
                    </div>
                    {(isOwn || canModerate) && (
                      <button
                        type="button"
                        className="post-comment-del"
                        aria-label="Delete comment"
                        disabled={deletingId === comment._id}
                        onClick={() => removeComment(comment._id)}
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </li>
                )
              })}
            </ul>
          ) : (
            <p className="post-comments-empty">No comments yet. Be the first to comment.</p>
          )}

          <form className="post-comment-form" onSubmit={submitComment}>
            <input
              type="text"
              className="input"
              placeholder="Write a comment…"
              maxLength={500}
              value={commentText}
              onChange={(event) => setCommentText(event.target.value)}
            />
            <Button type="submit" size="sm" disabled={commenting || !commentText.trim()}>
              <Send size={14} /> Send
            </Button>
          </form>
        </div>
      )}
    </Card>
  )
}

export default function PostsPage() {
  const { user } = useAuth()
  const [posts, setPosts] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadPosts = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const { data } = await api.get('/posts')
      setPosts(data.posts || [])
    } catch (requestError) {
      setError(getApiError(requestError))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { loadPosts() }, [loadPosts])

  function handleUpdatePost(postId, updater) {
    setPosts((current) => current.map((post) => (post._id === postId ? updater(post) : post)))
  }

  return (
    <div className="posts-page posts-page-centered">
      <div className="dashboard-welcome">
        <div><h1>Posts</h1></div>
        <Button variant="outline" size="sm" onClick={loadPosts} disabled={loading}>
          <RefreshCw size={14} className={loading ? 'analytics-spin' : ''} /> Refresh
        </Button>
      </div>

      {error && <div className="auth-error" role="alert">{error}</div>}

      {loading && !posts.length ? (
        <div className="table-state" role="status">Loading campus posts…</div>
      ) : posts.length === 0 ? (
        <Card className="heatmap-empty-card">
          <Sparkles size={24} />
          <b>No posts yet</b>
          <span>Completed &amp; verified cleanups published by supervisors will appear here.</span>
        </Card>
      ) : (
        <div className="posts-feed-centered">
          {posts.map((post) => (
            <PostCard
              key={post._id}
              post={post}
              currentUser={user}
              onUpdated={handleUpdatePost}
            />
          ))}
        </div>
      )}
    </div>
  )
}
