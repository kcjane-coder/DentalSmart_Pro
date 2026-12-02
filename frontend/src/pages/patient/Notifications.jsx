
import { useEffect, useState, useRef } from 'react';
import { createEcho } from '../../echo';

function Notifications() {
    const [notifications, setNotifications] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [unreadCount, setUnreadCount] = useState(0);
    const [markingAll, setMarkingAll] = useState(false);

    const notificationIds = useRef(new Set());

    const API_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000';

    const getHeaders = () => {
        const token = sessionStorage.getItem('auth_token');

        return {
            Authorization: `Bearer ${token}`,
            Accept: 'application/json',
            'Content-Type': 'application/json',
        };
    };

    // LOAD NOTIFICATIONS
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
                const userResponse = await fetch(
                    `${API_URL}/api/user`,
                    { headers }
                );

                if (!userResponse.ok) {
                    throw new Error('Unable to get user information.');
                }

                const user = await userResponse.json();

                // Get saved notifications
                const response = await fetch(
                    `${API_URL}/api/notifications`,
                    { headers }
                );

                if (!response.ok) {
                    throw new Error('Unable to load notifications.');
                }

                const data = await response.json();

                if (!active) return;

                const savedNotifications = data.notifications || [];

                notificationIds.current = new Set(
                    savedNotifications.map((item) =>
                        String(item.notification_id)
                    )
                );

                setNotifications(savedNotifications);
                setUnreadCount(Number(data.unread_count) || 0);

                // Connect to Reverb
                echo = createEcho(token);

                echo.private(`notifications.${user.id}`)
                    .listen('.new.notification', (event) => {
                        if (!active || !event.notification) return;

                        const notification = event.notification;
                        const id = String(notification.notification_id);

                        // Prevent duplicate notifications
                        if (notificationIds.current.has(id)) {
                            return;
                        }

                        notificationIds.current.add(id);

                        setNotifications((previous) => [
                            notification,
                            ...previous,
                        ]);

                        if (!notification.is_read) {
                            setUnreadCount((previous) => previous + 1);
                        }
                    });

            } catch (err) {
                if (active) {
                    setError(err.message || 'Unable to load notifications.');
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

    // MARK ONE NOTIFICATION AS READ
    async function markAsRead(notificationId) {
        const notification = notifications.find(
            (item) =>
                String(item.notification_id) === String(notificationId)
        );

        if (!notification || notification.is_read) return;

        try {
            const response = await fetch(
                `${API_URL}/api/notifications/${notificationId}/read`,
                {
                    method: 'PUT',
                    headers: getHeaders(),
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
    }

    // MARK ALL NOTIFICATIONS AS READ
    async function markAllAsRead() {
        if (unreadCount === 0) return;

        setMarkingAll(true);
        setError('');

        try {
            const response = await fetch(
                `${API_URL}/api/notifications/read-all`,
                {
                    method: 'PATCH',
                    headers: getHeaders(),
                }
            );

            const data = await response.json().catch(() => ({}));

            if (!response.ok) {
                throw new Error(
                    data.message || 'Unable to mark notifications as read.'
                );
            }

            setNotifications((previous) =>
                previous.map((notification) => ({
                    ...notification,
                    is_read: true,
                }))
            );

            setUnreadCount(0);

        } catch (err) {
            setError(err.message);
        } finally {
            setMarkingAll(false);
        }
    }

    // REFRESH NOTIFICATIONS
    async function handleRefresh() {
        const token = sessionStorage.getItem('auth_token');

        if (!token) {
            setError('Please log in again.');
            return;
        }

        try {
            setError('');

            const response = await fetch(
                `${API_URL}/api/notifications`,
                {
                    headers: getHeaders(),
                }
            );

            if (!response.ok) {
                throw new Error('Unable to refresh notifications.');
            }

            const data = await response.json();
            const savedNotifications = data.notifications || [];

            notificationIds.current = new Set(
                savedNotifications.map((item) =>
                    String(item.notification_id)
                )
            );

            setNotifications(savedNotifications);
            setUnreadCount(Number(data.unread_count) || 0);

        } catch (err) {
            setError(err.message);
        }
    }

    return (
        <div className="notifications-page">

            {/* HEADER */}
            <div className="notifications-header">
                <div>
                    <h1>Notifications</h1>
                    <p>Stay updated with your dental activities.</p>
                </div>

                <div className="notifications-header-actions">
                    <button
                        type="button"
                        className="notification-refresh-btn"
                        onClick={handleRefresh}
                    >
                        Refresh
                    </button>

                    <button
                        type="button"
                        className="mark-all-read"
                        onClick={markAllAsRead}
                        disabled={unreadCount === 0 || markingAll}
                    >
                        {markingAll
                            ? 'Please wait...'
                            : 'Mark all as read'}
                    </button>
                </div>
            </div>

            {/* UNREAD COUNT */}
            <div className="notification-unread-count">
                Unread notifications: <strong>{unreadCount}</strong>
            </div>

            {loading && (
                <p>Loading notifications...</p>
            )}

            {error && (
                <p className="notification-error">
                    {error}
                </p>
            )}

            {!loading && notifications.length === 0 && !error && (
                <p>No notifications yet.</p>
            )}

            {/* NOTIFICATION LIST */}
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
                                {notification.created_at
                                    ? new Date(
                                        notification.created_at
                                    ).toLocaleString('en-PH')
                                    : ''}
                            </span>
                        </div>

                        <div className="notification-actions">
                            {!notification.is_read ? (
                                <>
                                    <span className="unread-dot"></span>

                                    <button
                                        type="button"
                                        className="notification-read-btn"
                                        onClick={() =>
                                            markAsRead(
                                                notification.notification_id
                                            )
                                        }
                                    >
                                        Mark as Read
                                    </button>
                                </>
                            ) : (
                                <span className="notification-read-label">
                                    Read
                                </span>
                            )}
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}

export default Notifications;
