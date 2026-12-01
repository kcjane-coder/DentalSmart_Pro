
import { useEffect, useState } from 'react';

const API_URL = 'http://127.0.0.1:8000';

function StaffPosts() {
  const [posts, setPosts] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [archivingId, setArchivingId] = useState(null);
  const [error, setError] = useState('');

  const [showForm, setShowForm] = useState(false);
  const [editingPost, setEditingPost] = useState(null);

  const [caption, setCaption] = useState('');
  const [image, setImage] = useState(null);
  const [preview, setPreview] = useState('');
  const [isPublished, setIsPublished] = useState(true);

  // CUSTOM NOTIFICATIONS
  const [toast, setToast] = useState(null);

  // CUSTOM ARCHIVE CONFIRMATION
  const [confirmArchivePost, setConfirmArchivePost] = useState(null);

  const token = sessionStorage.getItem('auth_token');

  // ========================================
  // TOAST NOTIFICATION
  // ========================================

  const showToast = (message, type = 'success') => {
    setToast({
      id: Date.now(),
      message,
      type,
    });
  };

  useEffect(() => {
    if (!toast) return;

    const timer = setTimeout(() => {
      setToast(null);
    }, 3500);

    return () => clearTimeout(timer);
  }, [toast]);

  // ========================================
  // API REQUEST HELPER
  // ========================================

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
      throw new Error(
        data.message || `Request failed. Status: ${response.status}`
      );
    }

    return data;
  };

  // ========================================
  // CHECK PUBLISH STATUS
  // ========================================

  const isPostPublished = (post) => {
    return (
      post.is_published === true ||
      post.is_published === 1 ||
      post.is_published === '1'
    );
  };

  // ========================================
  // IMAGE URL
  // ========================================

  const getImageUrl = (path) => {
    if (!path) return '';

    if (
      path.startsWith('http://') ||
      path.startsWith('https://') ||
      path.startsWith('blob:')
    ) {
      return path;
    }

    return `${API_URL}/storage/${path.replace(/^\/+/, '')}`;
  };

  // ========================================
  // FETCH ACTIVE POSTS
  // ========================================

  const fetchPosts = async () => {
    try {
      setLoading(true);
      setError('');

      if (!token) {
        throw new Error('No login token found. Please log in again.');
      }

      const data = await apiRequest('/api/staff/posts');
      const fetchedPosts = data.posts || data.data || [];

      setPosts(fetchedPosts.filter((post) => !post.archive_at));
    } catch (err) {
      setError(err.message || 'Unable to connect to the server.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPosts();
  }, []);

  // ========================================
  // RESET FORM
  // ========================================

  const resetForm = () => {
    if (preview.startsWith('blob:')) {
      URL.revokeObjectURL(preview);
    }

    setCaption('');
    setImage(null);
    setPreview('');
    setIsPublished(true);
    setEditingPost(null);
    setShowForm(false);
  };

  // ========================================
  // OPEN CREATE FORM
  // ========================================

  const openCreateForm = () => {
    resetForm();
    setShowForm(true);
  };

  // ========================================
  // OPEN EDIT FORM
  // ========================================

  const openEditForm = (post) => {
    if (!post.post_id) {
      showToast('Post ID is missing. Please refresh the posts list.', 'error');
      return;
    }

    setEditingPost(post);
    setCaption(post.caption || '');
    setImage(null);
    setPreview(getImageUrl(post.image || post.media_path));
    setIsPublished(isPostPublished(post));
    setShowForm(true);
  };

  // ========================================
  // SELECT IMAGE
  // ========================================

  const handleImageChange = (e) => {
    const file = e.target.files?.[0];

    if (!file) return;

    if (!file.type.startsWith('image/')) {
      showToast('Please select a valid image.', 'error');
      e.target.value = '';
      return;
    }

    if (preview.startsWith('blob:')) {
      URL.revokeObjectURL(preview);
    }

    setImage(file);
    setPreview(URL.createObjectURL(file));
  };

  // ========================================
  // REMOVE PREVIEW IMAGE
  // ========================================

  const removePreview = () => {
    if (preview.startsWith('blob:')) {
      URL.revokeObjectURL(preview);
    }

    setImage(null);
    setPreview('');
  };

  // ========================================
  // CREATE / UPDATE POST
  // ========================================

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!caption.trim()) {
      showToast('Please enter a post caption.', 'error');
      return;
    }

    try {
      setSaving(true);

      const formData = new FormData();

      formData.append('caption', caption);
      formData.append('is_published', isPublished ? '1' : '0');

      if (image) {
        formData.append('image', image);
      }

      if (editingPost) {
        if (!editingPost.post_id) {
          throw new Error('Post ID is missing.');
        }

        formData.append('_method', 'PUT');

        await apiRequest(
          `/api/staff/posts/${editingPost.post_id}`,
          {
            method: 'POST',
            body: formData,
          }
        );

        resetForm();
        await fetchPosts();
        showToast('Clinic post updated successfully!');
      } else {
        await apiRequest('/api/staff/posts', {
          method: 'POST',
          body: formData,
        });

        resetForm();
        await fetchPosts();
        showToast('Clinic post created successfully!');
      }
    } catch (err) {
      showToast(err.message || 'Unable to save post.', 'error');
    } finally {
      setSaving(false);
    }
  };

  // ========================================
  // OPEN ARCHIVE CONFIRMATION
  // ========================================

  const handleArchive = (post) => {
    if (!post.post_id) {
      showToast('Post ID is missing. Please refresh the posts list.', 'error');
      return;
    }

    setConfirmArchivePost(post);
  };

  // ========================================
  // CONFIRM ARCHIVE
  // ========================================

  const confirmArchive = async () => {
    const post = confirmArchivePost;

    if (!post) return;

    try {
      setArchivingId(post.post_id);
      setError('');
      setConfirmArchivePost(null);

      await apiRequest(
        `/api/staff/posts/${post.post_id}/archive`,
        {
          method: 'POST',
        }
      );

      setPosts((previousPosts) =>
        previousPosts.filter((item) => item.post_id !== post.post_id)
      );

      showToast('Post moved to Archived Posts successfully!');
    } catch (err) {
      showToast(err.message || 'Unable to archive post.', 'error');
    } finally {
      setArchivingId(null);
    }
  };

  // ========================================
  // PUBLISH / UNPUBLISH
  // ========================================

  const togglePublish = async (post) => {
    if (!post.post_id) {
      showToast('Post ID is missing. Please refresh the posts list.', 'error');
      return;
    }

    try {
      const currentlyPublished = isPostPublished(post);

      await apiRequest(
        `/api/staff/posts/${post.post_id}`,
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            is_published: !currentlyPublished,
          }),
        }
      );

      await fetchPosts();

      showToast(
        currentlyPublished
          ? 'Post unpublished successfully!'
          : 'Post published successfully!'
      );
    } catch (err) {
      showToast(err.message || 'Unable to update post status.', 'error');
    }
  };

  // ========================================
  // SEARCH
  // ========================================

  const filteredPosts = posts.filter((post) => {
    const text = `${post.caption || ''} ${post.post_id || ''}`.toLowerCase();
    return text.includes(search.toLowerCase());
  });

  // ========================================
  // RENDER
  // ========================================

  return (
    <div className="staff-posts-page">

      {/* CUSTOM TOAST NOTIFICATION */}
      {toast && (
        <div
          key={toast.id}
          className={`staff-toast staff-toast-${toast.type}`}
          role="alert"
        >
          <div className="staff-toast-icon">
            {toast.type === 'success' ? '✓' : '✕'}
          </div>

          <div className="staff-toast-content">
            <strong>
              {toast.type === 'success' ? 'Success!' : 'Something went wrong'}
            </strong>
            <span>{toast.message}</span>
          </div>

          <button
            type="button"
            className="staff-toast-close"
            onClick={() => setToast(null)}
            aria-label="Close notification"
          >
            ×
          </button>

          <div className="staff-toast-progress" />
        </div>
      )}

      {/* CUSTOM ARCHIVE CONFIRMATION MODAL */}
      {confirmArchivePost && (
        <div
          className="staff-confirm-overlay"
          onClick={() => setConfirmArchivePost(null)}
        >
          <div
            className="staff-confirm-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="staff-confirm-icon">
              <span>!</span>
            </div>

            <h2>Move to Archived Posts?</h2>

            <p>
              Are you sure you want to archive this post?
              You can restore it anytime from Archived Posts.
            </p>

            <div className="staff-confirm-actions">
              <button
                type="button"
                className="staff-confirm-cancel"
                onClick={() => setConfirmArchivePost(null)}
              >
                Cancel
              </button>

              <button
                type="button"
                className="staff-confirm-archive"
                onClick={confirmArchive}
              >
                Move to Archive
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PAGE HEADER */}

      <div className="staff-posts-header">
        <div>
          <h1>Posts Management</h1>
          <p>
            Manage DentalSmart clinic announcements and publications.
          </p>
        </div>

        <div className="staff-posts-header-actions">
          <button
            className="staff-posts-refresh"
            onClick={fetchPosts}
            disabled={loading}
          >
            Refresh
          </button>

          <button
            className="staff-posts-create"
            onClick={openCreateForm}
          >
            + Create Post
          </button>
        </div>
      </div>

      {/* CREATE / EDIT FORM */}

      {showForm && (
        <div className="staff-posts-card staff-posts-form-card">
          <div className="staff-posts-form-header">
            <h2>
              {editingPost ? 'Edit Clinic Post' : 'Create Clinic Post'}
            </h2>

            <button
              type="button"
              className="staff-posts-close"
              onClick={resetForm}
            >
              ×
            </button>
          </div>

          <form onSubmit={handleSubmit}>
            <label>Post Caption</label>

            <textarea
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Write your clinic announcement, promotion, or dental care tips..."
              rows="5"
              maxLength="5000"
              required
            />

            <label>Upload Image</label>

            <input
              type="file"
              accept="image/png,image/jpeg,image/jpg,image/webp"
              onChange={handleImageChange}
            />

            {preview && (
              <div className="staff-posts-preview">
                <img src={preview} alt="Post preview" />

                <button
                  type="button"
                  onClick={removePreview}
                >
                  Remove Image
                </button>
              </div>
            )}

            <label className="staff-posts-publish-option">
              <input
                type="checkbox"
                checked={isPublished}
                onChange={(e) => setIsPublished(e.target.checked)}
              />
              Publish this post immediately
            </label>

            <div className="staff-posts-form-actions">
              <button
                type="button"
                className="staff-posts-cancel"
                onClick={resetForm}
                disabled={saving}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="staff-posts-submit"
                disabled={saving}
              >
                {saving
                  ? 'Saving...'
                  : editingPost
                    ? 'Save Changes'
                    : 'Publish Post'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ACTIVE POSTS LIST */}

      <div className="staff-posts-card">
        <div className="staff-posts-toolbar">
          <input
            type="text"
            placeholder="Search clinic posts..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />

          <span>{posts.length} Active Posts</span>
        </div>

        {loading ? (
          <p className="staff-posts-message">
            Loading posts...
          </p>
        ) : error ? (
          <div className="staff-posts-error">
            <p>{error}</p>
            <button onClick={fetchPosts}>
              Try Again
            </button>
          </div>
        ) : filteredPosts.length === 0 ? (
          <div className="staff-posts-empty">
            <h3>No Active Clinic Posts</h3>
            <p>
              Create a new DentalSmart clinic announcement.
            </p>
            <button onClick={openCreateForm}>
              + Create First Post
            </button>
          </div>
        ) : (
          <div className="staff-posts-grid">
            {filteredPosts.map((post) => {
              const published = isPostPublished(post);

              return (
                <div
                  className="staff-post-item"
                  key={post.post_id}
                >
                  {(post.image || post.media_path) && (
                    <img
                      className="staff-post-image"
                      src={getImageUrl(post.image || post.media_path)}
                      alt="Clinic post"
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

                    <p className="staff-post-caption">
                      {post.caption}
                    </p>

                    <span
                      className={`staff-post-status ${
                        published ? 'published' : 'draft'
                      }`}
                    >
                      {published ? 'Published' : 'Draft'}
                    </span>

                    <div className="staff-post-actions">
                      <button
                        type="button"
                        onClick={() => openEditForm(post)}
                        disabled={archivingId === post.post_id}
                      >
                        Edit
                      </button>

                      <button
                        type="button"
                        onClick={() => togglePublish(post)}
                        disabled={archivingId === post.post_id}
                      >
                        {published ? 'Unpublish' : 'Publish'}
                      </button>

                      <button
                        type="button"
                        className="delete"
                        onClick={() => handleArchive(post)}
                        disabled={archivingId === post.post_id}
                      >
                        {archivingId === post.post_id
                          ? 'Archiving...'
                          : 'Archive'}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

export default StaffPosts;
