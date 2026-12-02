
import { useEffect, useState } from 'react';

const API_URL = 'http://127.0.0.1:8000';

function StaffPosts() {
  const [posts, setPosts] = useState([]);
  const [discounts, setDiscounts] = useState([]);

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

  // DISCOUNT FORM
  const [showDiscountForm, setShowDiscountForm] = useState(false);
  const [discountPost, setDiscountPost] = useState(null);
  const [editingDiscount, setEditingDiscount] = useState(null);
  const [savingDiscount, setSavingDiscount] = useState(false);

  const [discountPercentage, setDiscountPercentage] = useState('');
  const [discountStartDate, setDiscountStartDate] = useState('');
  const [discountEndDate, setDiscountEndDate] = useState('');

  // NOTIFICATIONS
  const [toast, setToast] = useState(null);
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
      const validationErrors = data.errors
        ? Object.values(data.errors).flat().join(' ')
        : '';

      throw new Error(
        validationErrors ||
        data.message ||
        `Request failed. Status: ${response.status}`
      );
    }

    return data;
  };

  // ========================================
  // RESPONSE ARRAY HELPER
  // ========================================

  const getArray = (data, key) => {
    if (Array.isArray(data)) return data;
    if (Array.isArray(data?.[key])) return data[key];
    if (Array.isArray(data?.data)) return data.data;
    return [];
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
  // FETCH POSTS
  // ========================================

  const fetchPosts = async () => {
    try {
      setLoading(true);
      setError('');

      if (!token) {
        throw new Error('No login token found. Please log in again.');
      }

      const data = await apiRequest('/api/staff/posts');
      const fetchedPosts = getArray(data, 'posts');

      setPosts(fetchedPosts.filter((post) => !post.archive_at));
    } catch (err) {
      setError(err.message || 'Unable to connect to the server.');
    } finally {
      setLoading(false);
    }
  };

  // ========================================
  // FETCH DISCOUNTS
  // ========================================

  const fetchDiscounts = async () => {
    try {
      const data = await apiRequest('/api/staff/discounts');
      setDiscounts(getArray(data, 'discounts'));
    } catch (err) {
      console.error('Unable to fetch discounts:', err);
    }
  };

  useEffect(() => {
    fetchPosts();
    fetchDiscounts();
  }, []);

  // ========================================
  // RESET POST FORM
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
  // OPEN CREATE POST FORM
  // ========================================

  const openCreateForm = () => {
    resetForm();
    setShowForm(true);
  };

  // ========================================
  // OPEN EDIT POST FORM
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
  // ARCHIVE POST
  // ========================================

  const handleArchive = (post) => {
    if (!post.post_id) {
      showToast('Post ID is missing. Please refresh the posts list.', 'error');
      return;
    }

    setConfirmArchivePost(post);
  };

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
  // DATE HELPERS
  // ========================================

  const getTodayDate = () => {
    const today = new Date();
    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, '0');
    const day = String(today.getDate()).padStart(2, '0');

    return `${year}-${month}-${day}`;
  };

  const formatDate = (date) => {
    if (!date) return '';
    return String(date).substring(0, 10);
  };

  // ========================================
  // DISCOUNTS LINKED TO EACH POST
  // ========================================

  const getPostDiscounts = (postId) => {
    return discounts.filter(
      (discount) => String(discount.post_id) === String(postId)
    );
  };

  // ========================================
  // RESET DISCOUNT FORM
  // ========================================

  const resetDiscountForm = () => {
    setShowDiscountForm(false);
    setDiscountPost(null);
    setEditingDiscount(null);

    setDiscountPercentage('');
    setDiscountStartDate('');
    setDiscountEndDate('');
  };

  // ========================================
  // OPEN CREATE DISCOUNT FORM
  // ========================================

  const openDiscountForm = (post) => {
    if (!post.post_id) {
      showToast('Post ID is missing.', 'error');
      return;
    }

    if (!isPostPublished(post)) {
      showToast('Please publish this post before adding a promotion.', 'error');
      return;
    }

    setDiscountPost(post);
    setEditingDiscount(null);

    setDiscountPercentage('');
    setDiscountStartDate('');
    setDiscountEndDate('');

    setShowDiscountForm(true);
  };

  // ========================================
  // OPEN EDIT DISCOUNT FORM
  // ========================================

  const openEditDiscount = (post, discount) => {
    if (!discount.discount_id) {
      showToast('Discount ID is missing.', 'error');
      return;
    }

    setDiscountPost(post);
    setEditingDiscount(discount);

    setDiscountPercentage(String(discount.discount_percentage || ''));
    setDiscountStartDate(formatDate(discount.start_date));
    setDiscountEndDate(formatDate(discount.end_date));

    setShowDiscountForm(true);
  };

  // ========================================
  // SAVE DISCOUNT
  // ========================================

  const handleDiscountSubmit = async (e) => {
    e.preventDefault();

    if (!discountPost?.post_id) {
      showToast('Please select a valid post.', 'error');
      return;
    }

    const percentage = Number(discountPercentage);

    if (!percentage || percentage < 1 || percentage > 100) {
      showToast('Discount must be between 1% and 100%.', 'error');
      return;
    }

    if (!discountStartDate || !discountEndDate) {
      showToast('Please select the promotion dates.', 'error');
      return;
    }

    if (!editingDiscount && discountStartDate < getTodayDate()) {
      showToast('Promotion start date cannot be in the past.', 'error');
      return;
    }

    if (discountEndDate < discountStartDate) {
      showToast('End date cannot be earlier than start date.', 'error');
      return;
    }

    try {
      setSavingDiscount(true);

      const payload = {
        post_id: Number(discountPost.post_id),
        discount_percentage: percentage,
        start_date: discountStartDate,
        end_date: discountEndDate,
      };

      if (editingDiscount) {
        await apiRequest(
          `/api/staff/discounts/${editingDiscount.discount_id}`,
          {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(payload),
          }
        );

        showToast('Clinic-wide promotion updated successfully!');
      } else {
        await apiRequest('/api/staff/discounts', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(payload),
        });

        showToast('Clinic-wide promotion created successfully!');
      }

      resetDiscountForm();
      await fetchDiscounts();
    } catch (err) {
      showToast(err.message || 'Unable to save promotion.', 'error');
    } finally {
      setSavingDiscount(false);
    }
  };

  // ========================================
  // DELETE DISCOUNT
  // ========================================

  const deleteDiscount = async (discount) => {
    if (!discount.discount_id) {
      showToast('Discount ID is missing.', 'error');
      return;
    }

    const confirmed = window.confirm(
      'Are you sure you want to delete this promotion?'
    );

    if (!confirmed) return;

    try {
      await apiRequest(
        `/api/staff/discounts/${discount.discount_id}`,
        {
          method: 'DELETE',
        }
      );

      await fetchDiscounts();
      showToast('Promotion deleted successfully!');
    } catch (err) {
      showToast(err.message || 'Unable to delete promotion.', 'error');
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

      {/* TOAST */}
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

      {/* ARCHIVE CONFIRMATION */}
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

      {/* DISCOUNT MODAL */}
      {showDiscountForm && (
        <div
          className="staff-confirm-overlay staff-discount-overlay"
          onClick={resetDiscountForm}
        >
          <div
            className="staff-discount-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="staff-posts-form-header">
              <div>
                <h2>
                  {editingDiscount
                    ? 'Edit Clinic Promotion'
                    : 'Create Clinic Promotion'}
                </h2>

                <p>
                  Set a discount for the entire DentalSmart Clinic.
                </p>
              </div>

              <button
                type="button"
                className="staff-posts-close"
                onClick={resetDiscountForm}
                disabled={savingDiscount}
              >
                ×
              </button>
            </div>

            <div className="staff-discount-post-reference">
              <strong>Linked Clinic Post</strong>
              <p>{discountPost?.caption || 'Clinic post'}</p>
              <small>Post ID: {discountPost?.post_id}</small>
            </div>

            <form onSubmit={handleDiscountSubmit}>
              <div className="staff-discount-form-grid">

                <div className="staff-discount-field">
                  <label>Discount Percentage (%)</label>

                  <input
                    type="number"
                    min="1"
                    max="100"
                    step="0.01"
                    placeholder="Example: 20"
                    value={discountPercentage}
                    onChange={(e) => setDiscountPercentage(e.target.value)}
                    required
                  />

                  <small>
                    Enter a discount between 1% and 100%.
                  </small>
                </div>

                <div className="staff-discount-field">
                  <label>Promotion Start Date</label>

                  <input
                    type="date"
                    min={editingDiscount ? undefined : getTodayDate()}
                    value={discountStartDate}
                    onChange={(e) => setDiscountStartDate(e.target.value)}
                    required
                  />
                </div>

                <div className="staff-discount-field">
                  <label>Promotion End Date</label>

                  <input
                    type="date"
                    min={discountStartDate || getTodayDate()}
                    value={discountEndDate}
                    onChange={(e) => setDiscountEndDate(e.target.value)}
                    required
                  />
                </div>

              </div>

              <div className="staff-discount-schedules">
                <div className="staff-discount-schedules-header">
                  <div>
                    <h3>Clinic-wide Promotion</h3>
                    <p>
                      This discount applies to eligible appointments booked
                      within the promotion date range, regardless of dentist
                      or dental service.
                    </p>
                  </div>
                </div>
              </div>

              <div className="staff-posts-form-actions">
                <button
                  type="button"
                  className="staff-posts-cancel"
                  onClick={resetDiscountForm}
                  disabled={savingDiscount}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="staff-posts-submit"
                  disabled={savingDiscount}
                >
                  {savingDiscount
                    ? 'Saving...'
                    : editingDiscount
                      ? 'Update Promotion'
                      : 'Save Promotion'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PAGE HEADER */}
      <div className="staff-posts-header">
        <div>
          <h1>Posts Management</h1>
          <p>
            Manage DentalSmart clinic announcements, publications, and promotions.
          </p>
        </div>

        <div className="staff-posts-header-actions">
          <button
            className="staff-posts-create"
            onClick={openCreateForm}
          >
            + Create Post
          </button>
        </div>
      </div>

      {/* CREATE / EDIT POST FORM */}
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
              const postDiscounts = getPostDiscounts(post.post_id);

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

                    {/* POST PROMOTIONS */}
                    <div className="staff-post-discounts">
                      <div className="staff-post-discounts-heading">
                        <strong>
                          <i className="fa-solid fa-tags"></i>
                          Clinic Promotions
                        </strong>

                        <span>{postDiscounts.length}</span>
                      </div>

                      {postDiscounts.length === 0 ? (
                        <p className="staff-post-no-discount">
                          No promotion added to this post.
                        </p>
                      ) : (
                        postDiscounts.map((discount) => (
                          <div
                            className="staff-post-discount-item"
                            key={discount.discount_id}
                          >
                            <div className="staff-post-discount-info">
                              <strong>
                                {Number(discount.discount_percentage)}% OFF
                              </strong>

                              <span>
                                Entire DentalSmart Clinic
                              </span>

                              <small>
                                {formatDate(discount.start_date)}
                                {' to '}
                                {formatDate(discount.end_date)}
                              </small>

                              <small>
                                Status: {discount.status || 'active'}
                              </small>
                            </div>

                            <div className="staff-post-discount-actions">
                              <button
                                type="button"
                                onClick={() =>
                                  openEditDiscount(post, discount)
                                }
                              >
                                Edit
                              </button>

                              <button
                                type="button"
                                className="delete"
                                onClick={() => deleteDiscount(discount)}
                              >
                                Delete
                              </button>
                            </div>
                          </div>
                        ))
                      )}
                    </div>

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
                        className="staff-post-add-discount"
                        onClick={() => openDiscountForm(post)}
                        disabled={
                          archivingId === post.post_id || !published
                        }
                        title={
                          !published
                            ? 'Publish this post before adding a promotion.'
                            : 'Add a clinic-wide promotion'
                        }
                      >
                        <i className="fa-solid fa-tags"></i>
                        Add Discount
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
