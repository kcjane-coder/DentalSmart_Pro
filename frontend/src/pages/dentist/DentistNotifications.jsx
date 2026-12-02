
import { useEffect, useState, useCallback, useRef } from 'react';
import { createEcho } from '../../echo';

const API_URL = 'http://127.0.0.1:8000/api';

function DentistNotifications() {
    const [notifications, setNotifications] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [unreadCount, setUnreadCount] = useState(0);
    const [markingAll, setMarkingAll] = useState(false);

    // Prevent duplicate notifications from Reverb.
    const notificationIds = useRef(new Set());

    const fetchNotifications = useCallback(async (token) => {
        const response = await fetch(`${API_URL}/notifications`, {
            headers: {
                Authorization: `Bearer ${token}`,
                Accept: 'application/json',
            },
        });

        if (!response.ok) {
            throw new Error('Unable to load notifications.');
        }

        const data = await response.json();
        const savedNotifications = data.notifications || [];

        notificationIds.current = new Set(
            savedNotifications.map((item) =>
                String(item.notification_id)
            )
        );

        setNotifications(savedNotifications);
        setUnreadCount(Number(data.unread_count || 0));
    }, []);

    useEffect(() => {
        const token = sessionStorage.getItem('auth_token');

        if (!token) {
            setError('Please log in again.');
            setLoading(false);
            return;
        }

        let active = true;
        let echo = null;
        let channelName = null;

        const headers = {
            Authorization: `Bearer ${token}`,
            Accept: 'application/json',
        };

        async function initializeNotifications() {
            try {
                const userResponse = await fetch(`${API_URL}/user`, {
                    headers,
                });

                if (!userResponse.ok) {
                    throw new Error('Unable to get user information.');
                }

                const user = await userResponse.json();

                channelName = `notifications.${user.id}`;

                await fetchNotifications(token);

                if (!active) return;

                echo = createEcho(token);

                echo.private(channelName)
                    .listen('.new.notification', (event) => {
                        if (!active || !event.notification) return;

                        const newNotification = event.notification;
                        const notificationId = String(
                            newNotification.notification_id
                        );

                        // Ignore notifications already loaded or received.
                        if (notificationIds.current.has(notificationId)) {
                            return;
                        }

                        notificationIds.current.add(notificationId);

                        setNotifications((previous) => [
                            newNotification,
                            ...previous,
                        ]);

                        if (!newNotification.is_read) {
                            setUnreadCount((previous) => previous + 1);
                        }
                    });

            } catch (err) {
                if (active) {
                    setError(err.message || 'Something went wrong.');
                }
            } finally {
                if (active) {
                    setLoading(false);
                }
            }
        }

        initializeNotifications();

        // Fallback refresh every 30 seconds.
        const interval = setInterval(() => {
            if (active) {
                fetchNotifications(token).catch((err) => {
                    console.error('Notification refresh error:', err);
                });
            }
        }, 30000);

        return () => {
            active = false;
            clearInterval(interval);

            if (echo) {
                if (channelName) {
                    echo.leave(channelName);
                }

                echo.disconnect();
            }
        };
    }, [fetchNotifications]);

    const markAsRead = async (notificationId) => {
        const token = sessionStorage.getItem('auth_token');

        const notification = notifications.find(
            (item) =>
                String(item.notification_id) === String(notificationId)
        );

        if (!notification || notification.is_read) return;

        try {
            const response = await fetch(
                `${API_URL}/notifications/${notificationId}/read`,
                {
                    method: 'PUT',
                    headers: {
                        Authorization: `Bearer ${token}`,
                        Accept: 'application/json',
                    },
                }
            );

            const data = await response.json().catch(() => ({}));

            if (!response.ok) {
                throw new Error(
                    data.message || 'Unable to mark notification as read.'
                );
            }

            setNotifications((previous) =>
                previous.map((item) =>
                    String(item.notification_id) === String(notificationId)
                        ? { ...item, is_read: true }
                        : item
                )
            );

            setUnreadCount((previous) => Math.max(0, previous - 1));

        } catch (err) {
            setError(err.message);
        }
    };

    const markAllAsRead = async () => {
        const token = sessionStorage.getItem('auth_token');

        if (unreadCount === 0) return;

        setMarkingAll(true);

        try {
            const response = await fetch(
                `${API_URL}/notifications/read-all`,
                {
                    method: 'PUT',
                    headers: {
                        Authorization: `Bearer ${token}`,
                        Accept: 'application/json',
                    },
                }
            );

            const data = await response.json().catch(() => ({}));

            if (!response.ok) {
                throw new Error(
                    data.message || 'Unable to mark all notifications as read.'
                );
            }

            setNotifications((previous) =>
                previous.map((item) => ({
                    ...item,
                    is_read: true,
                }))
            );

            setUnreadCount(0);

        } catch (err) {
            setError(err.message);
        } finally {
            setMarkingAll(false);
        }
    };

    const handleRefresh = async () => {
        const token = sessionStorage.getItem('auth_token');

        try {
            setError('');
            await fetchNotifications(token);
        } catch (err) {
            setError(err.message);
        }
    };

    return (
        <div className="dentist-notifications-page">

            <div className="dentist-notifications-header">
                <div>
                    <h1>Notifications</h1>
                    <p>Stay updated with your appointment notifications.</p>
                </div>

                <button
                    className="dentist-mark-all-btn"
                    onClick={markAllAsRead}
                    disabled={unreadCount === 0 || markingAll}
                >
                    {markingAll ? 'Please wait...' : 'Mark All as Read'}
                </button>
            </div>

            <div className="dentist-notification-stats">
                <div className="dentist-notification-stat">
                    <span>Total Notifications</span>
                    <h2>{notifications.length}</h2>
                </div>

                <div className="dentist-notification-stat">
                    <span>Unread Notifications</span>
                    <h2>{unreadCount}</h2>
                </div>
            </div>

            <div className="dentist-notification-list">

                <div className="dentist-notification-list-header">
                    <h3>Recent Notifications</h3>

                    <button onClick={handleRefresh}>
                        Refresh
                    </button>
                </div>

                {loading ? (
                    <div className="dentist-notification-empty">
                        Loading notifications...
                    </div>
                ) : error ? (
                    <div className="dentist-notification-error">
                        {error}
                        <button onClick={handleRefresh}>
                            Try Again
                        </button>
                    </div>
                ) : notifications.length === 0 ? (
                    <div className="dentist-notification-empty">
                        <div className="dentist-notification-empty-icon">
                            <span>🔔</span>
                        </div>

                        <h3>No notifications yet</h3>

                        <p>
                            New appointment notifications will appear here.
                        </p>
                    </div>
                ) : (
                    notifications.map((notification) => (
                        <div
                            key={notification.notification_id}
                            className={`dentist-notification-card ${
                                notification.is_read
                                    ? 'is-read'
                                    : 'is-unread'
                            }`}
                            onClick={() => {
                                if (!notification.is_read) {
                                    markAsRead(
                                        notification.notification_id
                                    );
                                }
                            }}
                        >
                            <div className="dentist-notification-icon">
                                🔔
                            </div>

                            <div className="dentist-notification-content">
                                <div className="dentist-notification-top">
                                    <span className="dentist-notification-message">
                                        {notification.message}
                                    </span>

                                    {!notification.is_read && (
                                        <span className="dentist-unread-dot" />
                                    )}
                                </div>

                                <span className="dentist-notification-date">
                                    {notification.created_at
                                        ? new Date(
                                            notification.created_at
                                        ).toLocaleString('en-PH')
                                        : ''}
                                </span>
                            </div>

                            <div className="dentist-notification-action">
                                <span>
                                    {notification.is_read
                                        ? 'Read'
                                        : 'Mark read'}
                                </span>
                            </div>
                        </div>
                    ))
                )}
            </div>
        </div>
    );
}

export default DentistNotifications;
