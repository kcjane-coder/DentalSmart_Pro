
import { useEffect, useState } from 'react';
import '../../App.css';

const API_URL = 'http://127.0.0.1:8000';

function PatientDashboard() {
  const [userName, setUserName] = useState('Patient');
  const [currentUserId, setCurrentUserId] = useState(null);

  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);

  const [commentInputs, setCommentInputs] = useState({});
  const [comments, setComments] = useState({});
  const [showComments, setShowComments] = useState({});
  const [commentsLoading, setCommentsLoading] = useState({});
  const [commentsLoaded, setCommentsLoaded] = useState({});
  const [commentErrors, setCommentErrors] = useState({});
  const [submittingComments, setSubmittingComments] = useState({});
  const [deletingComments, setDeletingComments] = useState({});
  const [likingPosts, setLikingPosts] = useState({});

  const [commentToDelete, setCommentToDelete] = useState(null);

  const [error, setError] = useState('');
  const [selectedImage, setSelectedImage] = useState(null);

  // AUTH HEADERS
  const getHeaders = () => ({
    Accept: 'application/json',
    Authorization: `Bearer ${sessionStorage.getItem('auth_token')}`,
  });

  // ERROR MESSAGE
  const getErrorMessage = (data, fallback) => {
    if (data?.errors) {
      const firstError = Object.values(data.errors)[0];

      if (Array.isArray(firstError)) {
        return firstError[0];
      }
    }

    return data?.message || fallback;
  };

  // LOAD DASHBOARD
  useEffect(() => {
    fetchDashboardData();
  }, []);

  const fetchDashboardData = async () => {
    const token = sessionStorage.getItem('auth_token');

    if (!token) {
      setError('Please log in to view your dashboard.');
      setLoading(false);
      return;
    }

    try {
      setError('');

      const userResponse = await fetch(`${API_URL}/api/user`, {
        headers: getHeaders(),
      });

      const userData = await userResponse.json();

      if (!userResponse.ok) {
        throw new Error(
          getErrorMessage(userData, 'Unable to load user information.')
        );
      }

      const user = userData.user;

      setCurrentUserId(user.id);

      const fullName =
        `${user.first_name || ''} ${user.last_name || ''}`.trim();

      setUserName(fullName || user.name || user.email || 'Patient');

      const postsResponse = await fetch(
        `${API_URL}/api/patient/posts`,
        { headers: getHeaders() }
      );

      const postsData = await postsResponse.json();

      if (!postsResponse.ok) {
        throw new Error(
          getErrorMessage(postsData, 'Unable to fetch staff posts.')
        );
      }

      setPosts(
        (postsData.posts || []).map((post) => ({
          ...post,
          comments_count: Number(post.comments_count ?? 0),
          likes_count: Number(post.likes_count ?? 0),
          liked_by_me: Boolean(post.liked_by_me),
        }))
      );

    } catch (err) {
      console.error('Dashboard error:', err);
      setError(err.message || 'Something went wrong.');
    } finally {
      setLoading(false);
    }
  };

  // LOAD COMMENTS
  const fetchComments = async (postId, forceRefresh = false) => {
    if (commentsLoading[postId]) return;
    if (commentsLoaded[postId] && !forceRefresh) return;

    setCommentsLoading((previous) => ({
      ...previous,
      [postId]: true,
    }));

    setCommentErrors((previous) => ({
      ...previous,
      [postId]: '',
    }));

    try {
      const response = await fetch(
        `${API_URL}/api/patient/posts/${postId}/comments`,
        {
          headers: getHeaders(),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          getErrorMessage(data, 'Unable to load comments.')
        );
      }

      const loadedComments = data.comments || [];

      setComments((previous) => ({
        ...previous,
        [postId]: loadedComments,
      }));

      setCommentsLoaded((previous) => ({
        ...previous,
        [postId]: true,
      }));

      // Keep comment count synchronized with database
      setPosts((previous) =>
        previous.map((post) =>
          String(post.post_id) === String(postId)
            ? {
                ...post,
                comments_count: loadedComments.length,
              }
            : post
        )
      );

    } catch (err) {
      console.error('Comments error:', err);

      setCommentErrors((previous) => ({
        ...previous,
        [postId]: err.message || 'Unable to load comments.',
      }));

    } finally {
      setCommentsLoading((previous) => ({
        ...previous,
        [postId]: false,
      }));
    }
  };

  // OPEN / CLOSE COMMENTS
  const toggleComments = async (postId) => {
    const willOpen = !showComments[postId];

    setShowComments((previous) => ({
      ...previous,
      [postId]: willOpen,
    }));

    if (willOpen) {
      await fetchComments(postId);
    }
  };

  // LIKE / UNLIKE
  const handleLike = async (postId) => {
    if (likingPosts[postId]) return;

    setLikingPosts((previous) => ({
      ...previous,
      [postId]: true,
    }));

    try {
      const response = await fetch(
        `${API_URL}/api/patient/posts/${postId}/like`,
        {
          method: 'POST',
          headers: getHeaders(),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          getErrorMessage(data, 'Unable to like post.')
        );
      }

      setPosts((previous) =>
        previous.map((post) =>
          String(post.post_id) === String(postId)
            ? {
                ...post,
                liked_by_me: Boolean(data.liked),
                likes_count: Number(data.likes_count ?? post.likes_count),
              }
            : post
        )
      );

    } catch (err) {
      console.error('Like error:', err);
      alert(err.message);
    } finally {
      setLikingPosts((previous) => ({
        ...previous,
        [postId]: false,
      }));
    }
  };

  // COMMENT INPUT
  const handleCommentInput = (postId, value) => {
    setCommentInputs((previous) => ({
      ...previous,
      [postId]: value,
    }));

    setCommentErrors((previous) => ({
      ...previous,
      [postId]: '',
    }));
  };

  // SUBMIT COMMENT
  const handleComment = async (postId) => {
    const commentText = (commentInputs[postId] || '').trim();

    if (!commentText) {
      setCommentErrors((previous) => ({
        ...previous,
        [postId]: 'Please write a comment first.',
      }));
      return;
    }

    if (submittingComments[postId]) return;

    setSubmittingComments((previous) => ({
      ...previous,
      [postId]: true,
    }));

    setCommentErrors((previous) => ({
      ...previous,
      [postId]: '',
    }));

    try {
      const response = await fetch(
        `${API_URL}/api/patient/posts/${postId}/comments`,
        {
          method: 'POST',
          headers: {
            ...getHeaders(),
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            comment: commentText,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          getErrorMessage(data, 'Unable to add comment.')
        );
      }

      if (!data.comment) {
        throw new Error('Comment was saved, but the response was invalid.');
      }

      setComments((previous) => ({
        ...previous,
        [postId]: [
          ...(previous[postId] || []),
          data.comment,
        ],
      }));

      setPosts((previous) =>
        previous.map((post) =>
          String(post.post_id) === String(postId)
            ? {
                ...post,
                comments_count: (Number(post.comments_count) || 0) + 1,
              }
            : post
        )
      );

      setCommentInputs((previous) => ({
        ...previous,
        [postId]: '',
      }));

      setCommentsLoaded((previous) => ({
        ...previous,
        [postId]: true,
      }));

    } catch (err) {
      console.error('Submit comment error:', err);

      setCommentErrors((previous) => ({
        ...previous,
        [postId]: err.message || 'Unable to submit your comment.',
      }));

    } finally {
      setSubmittingComments((previous) => ({
        ...previous,
        [postId]: false,
      }));
    }
  };

  // OPEN DELETE CONFIRMATION
  const confirmDeleteComment = (postId, comment) => {
    if (String(comment.user_id) !== String(currentUserId)) {
      return;
    }

    setCommentToDelete({
      postId,
      commentId: comment.id,
      commentUserId: comment.user_id,
    });
  };

  // DELETE COMMENT - OWN COMMENTS ONLY
  const handleDeleteComment = async () => {
    if (!commentToDelete) return;

    const { postId, commentId, commentUserId } = commentToDelete;

    if (String(commentUserId) !== String(currentUserId)) {
      setCommentToDelete(null);
      return;
    }

    if (deletingComments[commentId]) return;

    setDeletingComments((previous) => ({
      ...previous,
      [commentId]: true,
    }));

    try {
      const response = await fetch(
        `${API_URL}/api/patient/posts/${postId}/comments/${commentId}`,
        {
          method: 'DELETE',
          headers: getHeaders(),
        }
      );

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          getErrorMessage(data, 'Unable to delete comment.')
        );
      }

      setComments((previous) => ({
        ...previous,
        [postId]: (previous[postId] || []).filter(
          (comment) => String(comment.id) !== String(commentId)
        ),
      }));

      setPosts((previous) =>
        previous.map((post) =>
          String(post.post_id) === String(postId)
            ? {
                ...post,
                comments_count: Math.max(
                  0,
                  (Number(post.comments_count) || 0) - 1
                ),
              }
            : post
        )
      );

      setCommentToDelete(null);

    } catch (err) {
      console.error('Delete comment error:', err);
      alert(err.message || 'Unable to delete comment.');

    } finally {
      setDeletingComments((previous) => ({
        ...previous,
        [commentId]: false,
      }));
    }
  };

  // FORMAT DATE
  const formatDate = (date) => {
    if (!date) return '';

    const parsedDate = new Date(date);

    if (Number.isNaN(parsedDate.getTime())) return '';

    return parsedDate.toLocaleString('en-US', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  };

  // IMAGE URL
  const getImageUrl = (image) => {
    if (!image) return null;

    if (image.startsWith('http')) return image;

    return `${API_URL}/storage/${image}`;
  };

  // CLOSE MODALS WITH ESCAPE
  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setSelectedImage(null);
        setCommentToDelete(null);
      }
    };

    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  // DASHBOARD UI
  return (
    <div className="dashboard-page">

      <div className="dashboard-welcome">
        <h1>
          Welcome back, {userName}! <span>👋</span>
        </h1>
      </div>

      <div className="dashboard-posts">

        {loading ? (
          <p>Loading posts...</p>
        ) : error ? (
          <div className="dashboard-post">
            <p>{error}</p>
          </div>
        ) : posts.length === 0 ? (
          <div className="dashboard-post">
            <p>No announcements or posts available yet.</p>
          </div>
        ) : (
          posts.map((post) => (
            <div className="dashboard-post" key={post.post_id}>

              {/* POST HEADER */}
              <div className="dashboard-post-header">
                <div className="dashboard-dentist-avatar dashboard-staff-avatar">
                  <i className="fa-solid fa-user"></i>
                </div>

                <div className="dashboard-dentist-info">
                  <h3>
                    DentalSmart
                    <i className="fa-solid fa-circle-check dashboard-verified"></i>
                  </h3>

                  <p>
                    DentalSmart
                    {post.created_at && ` • ${formatDate(post.created_at)}`}
                  </p>
                </div>
              </div>

              {/* CAPTION */}
              <div className="dashboard-post-caption">
                <p>{post.caption}</p>
              </div>

              {/* CLICKABLE IMAGE */}
              {post.image && (
                <div className="dashboard-post-image">
                  <img
                    src={getImageUrl(post.image)}
                    alt="DentalSmart staff post"
                    onClick={() =>
                      setSelectedImage(getImageUrl(post.image))
                    }
                    title="Click to view full photo"
                  />
                </div>
              )}

              {/* LIKE AND COMMENT ACTIONS */}
              <div className="dashboard-post-actions">

                <button
                  type="button"
                  onClick={() => handleLike(post.post_id)}
                  className={post.liked_by_me ? 'liked' : ''}
                  disabled={!!likingPosts[post.post_id]}
                >
                  <i
                    className={
                      post.liked_by_me
                        ? 'fa-solid fa-heart'
                        : 'fa-regular fa-heart'
                    }
                  ></i>

                  <span>
                    {likingPosts[post.post_id]
                      ? 'Please wait...'
                      : post.liked_by_me
                        ? 'Liked'
                        : 'Like'}
                    {' '}({post.likes_count || 0})
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => toggleComments(post.post_id)}
                >
                  <i className="fa-regular fa-comment"></i>

                  <span>
                    {showComments[post.post_id] ? 'Hide Comments' : 'Comment'}
                    {' '}({post.comments_count ?? 0})
                  </span>
                </button>

              </div>

              {/* COMMENTS SECTION */}
              {showComments[post.post_id] && (
                <div className="dashboard-comments">

                  <div className="dashboard-comment-list">

                    {commentsLoading[post.post_id] ? (
                      <p className="no-comments">
                        Loading comments...
                      </p>
                    ) : commentErrors[post.post_id] &&
                      !commentsLoaded[post.post_id] ? (
                      <div className="dashboard-comment-error">
                        <p>{commentErrors[post.post_id]}</p>

                        <button
                          type="button"
                          onClick={() => fetchComments(post.post_id, true)}
                        >
                          Try Again
                        </button>
                      </div>
                    ) : (comments[post.post_id] || []).length === 0 ? (
                      <p className="no-comments">
                        No comments yet. Be the first to comment!
                      </p>
                    ) : (
                      comments[post.post_id].map((comment) => (
                        <div
                          className="dashboard-comment"
                          key={comment.id}
                        >

                          <div className="dashboard-comment-header">

                            <strong>
                              {comment.user_name || 'Patient'}
                            </strong>

                            {currentUserId !== null &&
                              String(comment.user_id) === String(currentUserId) && (
                                <button
                                  type="button"
                                  className="dashboard-delete-comment"
                                  onClick={() =>
                                    confirmDeleteComment(
                                      post.post_id,
                                      comment
                                    )
                                  }
                                  disabled={!!deletingComments[comment.id]}
                                  title="Delete your comment"
                                >
                                  <i className="fa-solid fa-trash"></i>
                                  {' '}Delete
                                </button>
                              )}

                          </div>

                          <p>{comment.comment}</p>

                          <small>
                            {formatDate(comment.created_at)}
                          </small>

                        </div>
                      ))
                    )}

                  </div>

                  {commentErrors[post.post_id] &&
                    commentsLoaded[post.post_id] && (
                      <p className="dashboard-comment-error">
                        {commentErrors[post.post_id]}
                      </p>
                    )}

                  {/* COMMENT INPUT */}
                  <form
                    className="dashboard-comment-input"
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleComment(post.post_id);
                    }}
                  >
                    <input
                      type="text"
                      placeholder="Write a comment..."
                      value={commentInputs[post.post_id] || ''}
                      maxLength={2000}
                      disabled={!!submittingComments[post.post_id]}
                      onChange={(e) =>
                        handleCommentInput(post.post_id, e.target.value)
                      }
                    />

                    <button
                      type="submit"
                      disabled={
                        !!submittingComments[post.post_id] ||
                        !(commentInputs[post.post_id] || '').trim()
                      }
                    >
                      {submittingComments[post.post_id] ? (
                        'Sending...'
                      ) : (
                        <>
                          <i className="fa-solid fa-paper-plane"></i>
                          {' '}Send
                        </>
                      )}
                    </button>
                  </form>

                </div>
              )}

            </div>
          ))
        )}

      </div>

      {/* FULL SCREEN PHOTO VIEWER */}
      {selectedImage && (
        <div
          className="dashboard-image-modal"
          onClick={() => setSelectedImage(null)}
        >
          <button
            type="button"
            className="dashboard-image-close"
            onClick={() => setSelectedImage(null)}
            aria-label="Close full photo"
          >
            <i className="fa-solid fa-xmark"></i>
          </button>

          <img
            src={selectedImage}
            alt="Full size DentalSmart post"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}

      {/* DELETE COMMENT CONFIRMATION MODAL */}
      {commentToDelete && (
        <div
          className="dashboard-delete-modal-overlay"
          onClick={() => {
            if (!deletingComments[commentToDelete.commentId]) {
              setCommentToDelete(null);
            }
          }}
        >
          <div
            className="dashboard-delete-modal"
            onClick={(e) => e.stopPropagation()}
          >

            <div className="dashboard-delete-icon">
              <i className="fa-solid fa-trash"></i>
            </div>

            <h3>Delete Comment?</h3>

            <p>
              Are you sure you want to delete your comment?
              This action cannot be undone.
            </p>

            <div className="dashboard-delete-actions">

              <button
                type="button"
                className="dashboard-cancel-delete"
                onClick={() => setCommentToDelete(null)}
                disabled={!!deletingComments[commentToDelete.commentId]}
              >
                Cancel
              </button>

              <button
                type="button"
                className="dashboard-confirm-delete"
                onClick={handleDeleteComment}
                disabled={!!deletingComments[commentToDelete.commentId]}
              >
                {deletingComments[commentToDelete.commentId]
                  ? 'Deleting...'
                  : 'Delete'}
              </button>

            </div>
          </div>
        </div>
      )}

    </div>
  );
}

export default PatientDashboard;
