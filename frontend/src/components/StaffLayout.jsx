
import { useEffect, useState } from 'react';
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

function StaffLayout() {
  const navigate = useNavigate();
  const [user, setUser] = useState(getStoredUser);
  const [refreshing, setRefreshing] = useState(false);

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

  // REFRESH CURRENT PAGE
  const handleRefresh = () => {
    if (refreshing) return;

    setRefreshing(true);
    window.location.reload();
  };

  // LOGOUT
  const handleLogout = async () => {
    const token = sessionStorage.getItem('auth_token');

    try {
      await fetch(`${API_URL}/api/logout`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });
    } catch (error) {
      console.error('Logout error:', error);
    }

    sessionStorage.removeItem('auth_token');
    sessionStorage.removeItem('user');

    navigate('/Login');
  };

  const fullName = `${user.first_name || ''} ${user.last_name || ''}`.trim();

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
            <span>Staff Panel</span>
          </div>
        </div>

        {/* NAVIGATION */}
        <nav className="staff-navigation">

          <NavLink to="/staff/dashboard" className="staff-nav-link">
            <i className="fa-solid fa-chart-pie"></i>
            Dashboard
          </NavLink>

          <NavLink to="/staff/appointments" className="staff-nav-link">
            <i className="fa-solid fa-calendar-check"></i>
            Appointments
          </NavLink>

          <NavLink to="/staff/schedules" className="staff-nav-link">
            <i className="fa-solid fa-calendar-days"></i>
            Schedules
          </NavLink>

          <NavLink to="/staff/services" className="staff-nav-link">
            <i className="fa-solid fa-tooth"></i>
            Services
          </NavLink>

          <NavLink to="/staff/patients" className="staff-nav-link">
            <i className="fa-solid fa-users"></i>
            Patients
          </NavLink>

          <NavLink to="/staff/posts" className="staff-nav-link">
            <i className="fa-solid fa-tooth"></i>
            Posts
          </NavLink>

          <NavLink to="/staff/archived-posts" className="staff-nav-link">
            <i className="fa-solid fa-box-archive"></i>
            Archived Posts
          </NavLink>

          <NavLink to="/staff/reports" className="staff-nav-link">
            <i className="fa-solid fa-chart-column"></i>
            Report and Export
          </NavLink>

          <NavLink to="/staff/profile" className="staff-nav-link">
            <i className="fa-solid fa-user-gear"></i>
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
                  alt="Staff Profile"
                  key={user.profile_photo_url}
                />
              ) : (
                <i className="fa-solid fa-user"></i>
              )}
            </div>

            <div className="admin-user-details">
              <strong title={fullName}>
                {fullName || 'Staff User'}
              </strong>

              <span>{user.role || 'Staff'}</span>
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
              className={`staff-topbar-refresh ${refreshing ? 'refreshing' : ''}`}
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

export default StaffLayout;
