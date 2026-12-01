
import { useEffect, useState } from 'react';

const API_URL = 'http://127.0.0.1:8000';

function ArchivedPosts() {
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState(null);
  const [selectedPost, setSelectedPost] = useState(null);
  const [action, setAction] = useState('');
  const [processing, setProcessing] = useState(false);

  const token = sessionStorage.getItem('auth_token');

  const showToast = (message, type = 'success') => {
    setToast({ message, type, id: Date.now() });
  };

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(timer);
  }, [toast]);

  const apiRequest = async (url, options = {}) => {
    const response = await fetch(`${API_URL}${url}`, {
      ...options,
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
        ...options.headers,
      },
    });

    const text = await response.text();
    let data = {};

    try {
      data = text ? JSON.parse(text) : {};
    } catch {
      data = {};
    }

    if (!response.ok) {
      throw new Error(data.message || `Request failed: ${response.status}`);
    }

    return data;
  };

  const getImageUrl = (path) => {
    if (!path) return '';

    if (path.startsWith('http://') || path.startsWith('https://')) {
      return path;
    }

    return `${API_URL}/storage/${path.replace(/^\/+/, '')}`;
  };

  const fetchArchivedPosts = async () => {
    try {
      setLoading(true);
      setError('');

      if (!token) {
        throw new Error('No login token found. Please log in again.');
      }

      const data = await apiRequest('/api/staff/archived-posts');

      setPosts(data.posts || data.data || []);
    } catch (err) {
      setError(err.message || 'Unable to load archived posts.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchArchivedPosts();
  }, []);

  const openConfirmation = (post, type) => {
    setSelectedPost(post);
    setAction(type);
  };

  const closeConfirmation = () => {
    if (processing) return;
    setSelectedPost(null);
    setAction('');
  };

  const performAction = async () => {
    if (!selectedPost) return;

    try {
      setProcessing(true);

      if (action === 'restore') {
        await apiRequest(
          `/api/staff/archived-posts/${selectedPost.post_id}/restore`,
          { method: 'POST' }
        );

        setPosts((previous) =>
          previous.filter((post) => post.post_id !== selectedPost.post_id)
        );

        showToast('Post restored successfully!');
      }

      if (action === 'delete') {
        await apiRequest(
          `/api/staff/archived-posts/${selectedPost.post_id}`,
          { method: 'DELETE' }
        );

        setPosts((previous) =>
          previous.filter((post) => post.post_id !== selectedPost.post_id)
        );

        showToast('Post permanently deleted!');
      }

      closeConfirmation();
    } catch (err) {
      showToast(err.message || 'Unable to complete the action.', 'error');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="staff-posts-page">

      {toast && (
        <div className={`staff-toast staff-toast-${toast.type}`} role="alert">
          <div className="staff-toast-icon">
            {toast.type === 'success' ? '✓' : '✕'}
          </div>

          <div className="staff-toast-content">
            <strong>
              {toast.type === 'success' ? 'Success!' : 'Error'}
            </strong>
            <span>{toast.message}</span>
          </div>

          <button
            className="staff-toast-close"
            onClick={() => setToast(null)}
          >
            ×
          </button>

          <div className="staff-toast-progress" />
        </div>
      )}

      {selectedPost && (
        <div
          className="staff-confirm-overlay"
          onClick={closeConfirmation}
        >
          <div
            className="staff-confirm-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="staff-confirm-icon">
              <span>{action === 'restore' ? '↶' : '!'}</span>
            </div>

            <h2>
              {action === 'restore'
                ? 'Restore this post?'
                : 'Delete permanently?'}
            </h2>

            <p>
              {action === 'restore'
                ? 'This post will be returned to Active Posts.'
                : 'This post will be permanently deleted. This action cannot be undone.'}
            </p>

            <div className="staff-confirm-actions">
              <button
                className="staff-confirm-cancel"
                onClick={closeConfirmation}
                disabled={processing}
              >
                Cancel
              </button>

              <button
                className="staff-confirm-archive"
                onClick={performAction}
                disabled={processing}
              >
                {processing
                  ? 'Processing...'
                  : action === 'restore'
                    ? 'Restore Post'
                    : 'Delete Permanently'}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="staff-posts-header">
        <div>
          <h1>Archived Posts</h1>
          <p>View, restore, or permanently delete archived clinic posts.</p>
        </div>

        <div className="staff-posts-header-actions">
          <button
            className="staff-posts-refresh"
            onClick={fetchArchivedPosts}
            disabled={loading}
          >
            Refresh
          </button>
        </div>
      </div>

      <div className="staff-posts-card">
        <div className="staff-posts-toolbar">
          <span>{posts.length} Archived Posts</span>
        </div>

        {loading ? (
          <p className="staff-posts-message">Loading archived posts...</p>
        ) : error ? (
          <div className="staff-posts-error">
            <p>{error}</p>
            <button onClick={fetchArchivedPosts}>Try Again</button>
          </div>
        ) : posts.length === 0 ? (
          <div className="staff-posts-empty">
            <h3>No Archived Posts</h3>
            <p>Posts that you archive will appear here.</p>
          </div>
        ) : (
          <div className="staff-posts-grid">
            {posts.map((post) => (
              <div className="staff-post-item" key={post.post_id}>
                {(post.image || post.media_path) && (
                  <img
                    className="staff-post-image"
                    src={getImageUrl(post.image || post.media_path)}
                    alt="Archived clinic post"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                  />
                )}

                <div className="staff-post-content">
                  <div className="staff-post-meta">
                    <span>DentalSmart Clinic</span>
                    <span>
                      {post.created_at
                        ? new Date(post.created_at).toLocaleDateString()
                        : 'N/A'}
                    </span>
                  </div>

                  <p className="staff-post-caption">{post.caption}</p>

                  <span className="staff-post-status draft">
                    Archived
                  </span>

                  <div className="staff-post-actions">
                    <button
                      type="button"
                      onClick={() => openConfirmation(post, 'restore')}
                    >
                      Restore
                    </button>

                    <button
                      type="button"
                      className="delete"
                      onClick={() => openConfirmation(post, 'delete')}
                    >
                      Delete Permanently
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default ArchivedPosts;
