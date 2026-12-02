
import { useEffect, useState, useCallback } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';

const API_URL = 'http://127.0.0.1:8000';

function getStoredUser() {
  try {
    return JSON.parse(sessionStorage.getItem('user') || '{}');
  } catch {
    return {};
  }
}

function getPhotoUrl(url) {
  if (!url) return '';

  if (url.startsWith('http://') || url.startsWith('https://')) {
    return url;
  }

  return `${API_URL}${url.startsWith('/') ? '' : '/'}${url}`;
}

function PatientLayout() {
  const navigate = useNavigate();

  const [user, setUser] = useState(getStoredUser);
  const [refreshing, setRefreshing] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  // FETCH UNREAD NOTIFICATION COUNT
  const fetchUnreadCount = useCallback(async () => {
    const token = sessionStorage.getItem('auth_token');

    if (!token) return;

    try {
      const response = await fetch(`${API_URL}/api/notifications`, {
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });

      if (!response.ok) return;

      const data = await response.json();

      setUnreadCount(Number(data.unread_count) || 0);
    } catch (error) {
      console.error('Notification count error:', error);
    }
  }, []);

  // UPDATE SIDEBAR USER INFORMATION
  useEffect(() => {
    const updateUser = () => {
      setUser(getStoredUser());
    };

    window.addEventListener('userUpdated', updateUser);

    return () => {
      window.removeEventListener('userUpdated', updateUser);
    };
  }, []);

  // FETCH NOTIFICATION COUNT AND REFRESH EVERY 30 SECONDS
  useEffect(() => {
    fetchUnreadCount();

    const interval = setInterval(fetchUnreadCount, 30000);

    return () => clearInterval(interval);
  }, [fetchUnreadCount]);

  // REFRESH CURRENT PAGE
  const handleRefresh = () => {
    if (refreshing) return;

    setRefreshing(true);
    window.location.reload();
  };

  // LOGOUT
  async function handleLogout() {
    const token = sessionStorage.getItem('auth_token');

    try {
      if (token) {
        await fetch(`${API_URL}/api/logout`, {
          method: 'POST',
          headers: {
            Accept: 'application/json',
            Authorization: `Bearer ${token}`,
          },
        });
      }
    } catch (error) {
      console.error('Logout error:', error);
    } finally {
      sessionStorage.removeItem('auth_token');
      sessionStorage.removeItem('user');

      navigate('/Login', { replace: true });
    }
  }

  const fullName =
    `${user.first_name || ''} ${user.last_name || ''}`.trim();

  return (
    <div className="dentist-layout">
      <aside className="dentist-sidebar">

        {/* BRAND */}
        <div className="dentist-brand">
          <div className="dentist-brand-icon">
            <img
              src="https://i.pinimg.com/736x/4f/0c/05/4f0c05eb95fdfd934b44d297e988fc73.jpg"
              alt="DentalSmart Logo"
            />
          </div>

          <div>
            <h2>DentalSmart</h2>
            <span>Patient Panel</span>
          </div>
        </div>

        {/* NAVIGATION */}
        <nav className="staff-navigation">

          <NavLink
            to="/patient/dashboard"
            className="staff-nav-link"
          >
            <i className="fa-solid fa-chart-pie"></i>
            Dashboard
          </NavLink>

          <NavLink
            to="/patient/appointment-history"
            className="staff-nav-link"
          >
            <i className="fa-solid fa-calendar-check"></i>
            Appointments
          </NavLink>

          {/* NOTIFICATIONS WITH UNREAD BADGE */}
          <NavLink
            to="/patient/notifications"
            className="staff-nav-link"
          >
            <i className="fa-solid fa-bell"></i>

            <span>Notifications</span>

            {unreadCount > 0 && (
              <span className="dentist-sidebar-notification-badge">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </NavLink>

          <NavLink
            to="/patient/ai-assistance"
            className="staff-nav-link"
          >
            <i className="fa-solid fa-robot"></i>
            AI Book Assistance
          </NavLink>

          <NavLink
            to="/patient/profile"
            className="staff-nav-link"
          >
            <i className="fa-solid fa-tooth"></i>
            Profile
          </NavLink>

        </nav>

        {/* SIDEBAR USER */}
        <div className="admin-sidebar-bottom">

          <div className="admin-user">

            <div className="admin-user-avatar">
              {user.profile_photo_url ? (
                <img
                  src={getPhotoUrl(user.profile_photo_url)}
                  alt="Patient Profile"
                  key={user.profile_photo_url}
                />
              ) : (
                <i className="fa-solid fa-user"></i>
              )}
            </div>

            <div className="admin-user-details">
              <strong title={fullName}>
                {fullName || 'Patient User'}
              </strong>

              <span>{user.role || 'Patient'}</span>
            </div>

          </div>

          <button
            type="button"
            className="logout-link"
            onClick={handleLogout}
          >
            <i className="fa-solid fa-right-from-bracket"></i>
            <span>Logout</span>
          </button>

        </div>
      </aside>

      {/* MAIN CONTENT */}
      <main className="admin-main">

        {/* TOPBAR */}
        <header className="admin-topbar">

          <div className="admin-topbar-right">

            {/* GLOBAL REFRESH BUTTON */}
            <button
              type="button"
              className={`staff-topbar-refresh ${
                refreshing ? 'refreshing' : ''
              }`}
              onClick={handleRefresh}
              disabled={refreshing}
              title="Refresh current page"
            >
              <i className="fa-solid fa-rotate"></i>

              <span>
                {refreshing ? 'Refreshing...' : 'Refresh'}
              </span>
            </button>

            {/* CLINIC STATUS */}
            <span className="clinic-status">
              <span></span>
              Clinic Online
            </span>

          </div>

        </header>

        <Outlet />

      </main>
    </div>
  );
}

export default PatientLayout;
