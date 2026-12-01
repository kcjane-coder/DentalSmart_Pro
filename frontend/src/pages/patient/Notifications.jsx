
import { useEffect, useState } from 'react';
import { createEcho } from '../../echo';

function Notifications() {
    const [notifications, setNotifications] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [unreadCount, setUnreadCount] = useState(0);

    const API_URL = import.meta.env.VITE_API_URL;

    useEffect(() => {
        const token = sessionStorage.getItem('auth_token');

        if (!token) {
            setError('Please log in to view notifications.');
            setLoading(false);
            return;
        }

        let echo;
        let active = true;

        const headers = {
            Authorization: `Bearer ${token}`,
            Accept: 'application/json',
        };

        async function loadNotifications() {
            try {
                // Get logged-in user
                const userResponse = await fetch(`${API_URL}/api/user`, {
                    headers,
                });

                if (!userResponse.ok) {
                    throw new Error('Unable to get user information.');
                }

                const user = await userResponse.json();

                // Get saved notifications
                const response = await fetch(`${API_URL}/api/notifications`, {
                    headers,
                });

                if (!response.ok) {
                    throw new Error('Unable to load notifications.');
                }

                const data = await response.json();

                if (!active) return;

                setNotifications(data.notifications || []);
                setUnreadCount(data.unread_count || 0);

                // Connect to Reverb
                echo = createEcho(token);

                echo.private(`notifications.${user.id}`)
                    .listen('.new.notification', (event) => {
                        const notification = event.notification;

                        setNotifications((previous) => {
                            if (previous.some(
                                (item) => item.notification_id === notification.notification_id
                            )) {
                                return previous;
                            }

                            return [notification, ...previous];
                        });

                        setUnreadCount((previous) => previous + 1);
                    });

            } catch (err) {
                if (active) {
                    setError(err.message);
                }
            } finally {
                if (active) {
                    setLoading(false);
                }
            }
        }

        loadNotifications();

        return () => {
            active = false;

            if (echo) {
                echo.leaveAllChannels();
                echo.disconnect();
            }
        };
    }, [API_URL]);

    async function markAllAsRead() {
  const token = sessionStorage.getItem('auth_token');

  try {
    const response = await fetch(
      `${API_URL}/api/notifications/read-all`,
      {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
      }
    );

    const data = await response.json();

    if (!response.ok) {
      console.error('Mark as read error:', data);
      throw new Error(data.message || 'Unable to mark notifications as read.');
    }

    setNotifications((previous) =>
      previous.map((notification) => ({
        ...notification,
        is_read: true,
      }))
    );

    setUnreadCount(0);
  } catch (error) {
    console.error(error);
    setError(error.message);
  }
}

    return (
        <div className="notifications-page">
            <div className="notifications-header">
                <div>
                    <h1>Notifications</h1>
                    <p>Stay updated with your dental activities.</p>
                </div>

                <button
                    className="mark-all-read"
                    onClick={markAllAsRead}
                    disabled={unreadCount === 0}
                >
                    Mark all as read
                </button>
            </div>

            {loading && <p>Loading notifications...</p>}

            {error && <p className="notification-error">{error}</p>}

            {!loading && notifications.length === 0 && (
                <p>No notifications yet.</p>
            )}

            <div className="notifications-list">
                {notifications.map((notification) => (
                    <div
                        className={`notification-item ${
                            !notification.is_read ? 'unread' : ''
                        }`}
                        key={notification.notification_id}
                    >
                        <div className="notification-icon appointment">
                            <i className="fa-solid fa-bell"></i>
                        </div>

                        <div className="notification-content">
                            <h3>Appointment Notification</h3>
                            <p>{notification.message}</p>
                            <span>
                                {new Date(notification.created_at).toLocaleString()}
                            </span>
                        </div>

                        {!notification.is_read && (
                            <span className="unread-dot"></span>
                        )}
                    </div>
                ))}
            </div>
        </div>
    );
}

export default Notifications;
