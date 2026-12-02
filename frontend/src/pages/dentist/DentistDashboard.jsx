
import { useEffect, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { createEcho } from '../../echo';

const API = 'http://127.0.0.1:8000/api';

function DentistDashboard() {
  const navigate = useNavigate();

  const [appointments, setAppointments] = useState([]);
  const [weeklySchedules, setWeeklySchedules] = useState([]);

  const [statistics, setStatistics] = useState({
    total_today: 0,
    confirmed: 0,
    pending: 0,
    weekly_slots: 0,
  });

  const [filterStatus, setFilterStatus] = useState('today');
  const [selectedCard, setSelectedCard] = useState('total');
  const [showWeeklySchedule, setShowWeeklySchedule] = useState(false);

  const [currentDate, setCurrentDate] = useState(new Date());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // QUICK ACTION STATES
  const [completingId, setCompletingId] = useState(null);
  const [selectedAppointment, setSelectedAppointment] = useState(null);

  const [toast, setToast] = useState({
    show: false,
    message: '',
    type: 'success',
  });

  const toastTimer = useRef(null);

  // NOTIFICATION STATES
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);

  // PREVENT DUPLICATE NOTIFICATIONS
  const receivedNotificationIds = useRef(new Set());

  // AUTOMATIC DATE UPDATE
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentDate(new Date());
    }, 30000);

    return () => clearInterval(timer);
  }, []);

  // CLEANUP TOAST TIMER
  useEffect(() => {
    return () => {
      if (toastTimer.current) {
        clearTimeout(toastTimer.current);
      }
    };
  }, []);

  // TOAST
  const showToast = (message, type = 'success') => {
    if (toastTimer.current) {
      clearTimeout(toastTimer.current);
    }

    setToast({
      show: true,
      message,
      type,
    });

    toastTimer.current = setTimeout(() => {
      setToast({
        show: false,
        message: '',
        type: 'success',
      });
    }, 2500);
  };

  // DATE HELPERS
  const toDateString = (date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');

    return `${year}-${month}-${day}`;
  };

  const getCurrentWeek = () => {
    const today = new Date();
    const monday = new Date(today);

    const day = today.getDay();
    monday.setDate(today.getDate() + (day === 0 ? -6 : 1 - day));
    monday.setHours(0, 0, 0, 0);

    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);

    return {
      monday: toDateString(monday),
      sunday: toDateString(sunday),
    };
  };

  // FETCH DASHBOARD AND SCHEDULES
  useEffect(() => {
    let isMounted = true;

    const fetchDashboard = async () => {
      const token = sessionStorage.getItem('auth_token');

      if (!token) {
        if (isMounted) {
          setError('Please log in again.');
          setLoading(false);
        }
        return;
      }

      try {
        const headers = {
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
        };

        const dashboardResponse = await fetch(
          `${API}/dentist/dashboard`,
          {
            method: 'GET',
            headers,
          }
        );

        const dashboardData = await dashboardResponse.json();

        if (!dashboardResponse.ok) {
          throw new Error(
            dashboardData.message || 'Unable to load dashboard.'
          );
        }

        const schedulesResponse = await fetch(
          `${API}/dentist/schedules`,
          {
            method: 'GET',
            headers,
          }
        );

        const schedulesData = await schedulesResponse.json();

        if (!schedulesResponse.ok) {
          throw new Error(
            schedulesData.message || 'Unable to load schedules.'
          );
        }

        const { monday, sunday } = getCurrentWeek();

        const activeSchedules = (schedulesData.schedules || [])
          .filter((schedule) => {
            return (
              Number(schedule.is_available) === 1 &&
              schedule.available_date >= monday &&
              schedule.available_date <= sunday
            );
          })
          .sort((a, b) => {
            const dateCompare = a.available_date.localeCompare(
              b.available_date
            );

            if (dateCompare !== 0) return dateCompare;

            return a.start_time.localeCompare(b.start_time);
          });

        if (isMounted) {
          setStatistics({
            total_today: dashboardData.statistics?.total_today ?? 0,
            confirmed: dashboardData.statistics?.confirmed ?? 0,
            pending: dashboardData.statistics?.pending ?? 0,
            weekly_slots: activeSchedules.length,
          });

          setAppointments(dashboardData.appointments || []);
          setWeeklySchedules(activeSchedules);
          setError('');
        }
      } catch (err) {
        console.error('Dentist Dashboard Error:', err);

        if (isMounted) {
          setError(err.message || 'Something went wrong.');
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    fetchDashboard();

    const refresh = setInterval(fetchDashboard, 30000);

    return () => {
      isMounted = false;
      clearInterval(refresh);
    };
  }, []);

  // ========================================
  // QUICK ACTION: COMPLETE APPOINTMENT
  // ========================================

  const handleCompleteAppointment = async () => {
    if (!selectedAppointment?.appointment_id) {
      showToast('Invalid appointment.', 'error');
      return;
    }

    const appointment = selectedAppointment;

    if (appointment.status !== 'approved') {
      showToast(
        'Only confirmed appointments can be completed.',
        'error'
      );

      setSelectedAppointment(null);
      return;
    }

    const appointmentId = appointment.appointment_id;
    const token = sessionStorage.getItem('auth_token');

    if (!token) {
      showToast('Please log in again.', 'error');
      return;
    }

    setCompletingId(appointmentId);

    try {
      const response = await fetch(
        `${API}/appointments/${appointmentId}`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            status: 'completed',
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message || 'Unable to complete this appointment.'
        );
      }

      // UPDATE APPOINTMENT TABLE IMMEDIATELY
      setAppointments((previous) =>
        previous.map((item) =>
          Number(item.appointment_id) === Number(appointmentId)
            ? {
                ...item,
                status: 'completed',
              }
            : item
        )
      );

      // UPDATE CONFIRMED COUNT
      setStatistics((previous) => ({
        ...previous,
        confirmed: Math.max(0, previous.confirmed - 1),
      }));

      setSelectedAppointment(null);

      showToast(
        'Appointment successfully marked as completed!',
        'success'
      );
    } catch (err) {
      console.error('Complete Appointment Error:', err);

      showToast(
        err.message || 'Something went wrong.',
        'error'
      );
    } finally {
      setCompletingId(null);
    }
  };

  // FETCH NOTIFICATIONS
  const fetchNotifications = async () => {
    const token = sessionStorage.getItem('auth_token');

    if (!token) return;

    try {
      const response = await fetch(`${API}/notifications`, {
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message || 'Unable to load notifications.'
        );
      }

      const fetchedNotifications = data.notifications || [];

      setNotifications(fetchedNotifications);
      setUnreadCount(Number(data.unread_count || 0));

      receivedNotificationIds.current = new Set(
        fetchedNotifications.map((item) => item.notification_id)
      );
    } catch (err) {
      console.error('Notification Error:', err);
    }
  };

  // INITIAL NOTIFICATIONS + REAL-TIME REVERB
  useEffect(() => {
    let echoInstance = null;
    let isMounted = true;

    const initializeNotifications = async () => {
      const token = sessionStorage.getItem('auth_token');

      if (!token) return;

      try {
        const userResponse = await fetch(`${API}/user`, {
          headers: {
            Accept: 'application/json',
            Authorization: `Bearer ${token}`,
          },
        });

        const userData = await userResponse.json();

        if (!userResponse.ok) {
          throw new Error(
            userData.message || 'Unable to get user.'
          );
        }

        const user = userData.user;

        if (!user?.id) {
          throw new Error(
            'Unable to identify the logged-in dentist.'
          );
        }

        if (!isMounted) return;

        await fetchNotifications();

        if (!isMounted) return;

        echoInstance = createEcho(token);

        echoInstance
          .private(`notifications.${user.id}`)
          .listen('.new.notification', (event) => {
            if (!isMounted || !event?.notification) return;

            const incoming = event.notification;
            const notificationId = incoming.notification_id;

            if (
              receivedNotificationIds.current.has(notificationId)
            ) {
              return;
            }

            receivedNotificationIds.current.add(notificationId);

            setNotifications((previous) => [
              incoming,
              ...previous.filter(
                (item) =>
                  item.notification_id !== notificationId
              ),
            ]);

            if (!incoming.is_read) {
              setUnreadCount((previous) => previous + 1);
            }
          });

      } catch (err) {
        console.error(
          'Notification Initialization Error:',
          err
        );
      }
    };

    initializeNotifications();

    const notificationRefresh = setInterval(() => {
      if (isMounted) {
        fetchNotifications();
      }
    }, 30000);

    return () => {
      isMounted = false;
      clearInterval(notificationRefresh);

      if (echoInstance) {
        echoInstance.leaveAllChannels();
        echoInstance.disconnect();
      }
    };
  }, []);

  // FORMAT CURRENT DATE
  const formattedDate = currentDate.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  // FORMAT TIME
  const formatTime = (time) => {
    if (!time) return '--';

    const [hours, minutes] = time.slice(0, 5).split(':');

    const date = new Date();
    date.setHours(Number(hours), Number(minutes), 0);

    return date.toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
    });
  };

  // FORMAT STATUS
  const formatStatus = (status) => {
    if (status === 'approved') return 'Confirmed';
    if (status === 'pending') return 'Pending';
    if (status === 'in_progress') return 'In Progress';
    if (status === 'completed') return 'Completed';
    if (status === 'cancelled') return 'Cancelled';

    return status || '--';
  };

  // GET APPOINTMENT DATE
  const getAppointmentDate = (appointment) => {
    return (
      appointment.available_date ||
      appointment.appointment_date ||
      appointment.schedule_date ||
      ''
    );
  };

  // FILTER APPOINTMENTS
  const todayDate = toDateString(currentDate);

  const filteredAppointments = appointments.filter((appointment) => {
    if (filterStatus === 'all') {
      return true;
    }

    if (filterStatus === 'today') {
      return getAppointmentDate(appointment) === todayDate;
    }

    if (filterStatus === 'confirmed') {
      return appointment.status === 'approved';
    }

    return appointment.status === filterStatus;
  });

  // STATISTICS CARD CLICK HANDLER
  const handleCardClick = (card) => {
    if (card === 'weekly') {
      const next = !showWeeklySchedule;

      setShowWeeklySchedule(next);
      setSelectedCard(next ? 'weekly' : '');

      return;
    }

    setShowWeeklySchedule(false);
    setSelectedCard(card);

    if (card === 'total') {
      setFilterStatus('today');
    } else if (card === 'confirmed') {
      setFilterStatus('confirmed');
    } else if (card === 'pending') {
      setFilterStatus('pending');
    }
  };

  // DROPDOWN FILTER HANDLER
  const handleFilterChange = (value) => {
    setFilterStatus(value);
    setShowWeeklySchedule(false);

    if (value === 'today') {
      setSelectedCard('total');
    } else if (value === 'confirmed') {
      setSelectedCard('confirmed');
    } else if (value === 'pending') {
      setSelectedCard('pending');
    } else {
      setSelectedCard('');
    }
  };

  const displayedAppointments = filteredAppointments;

  // WEEKLY SCHEDULE DISPLAY
  const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

  const { monday } = getCurrentWeek();

  const weeklyDays = DAYS.map((day, index) => {
    const date = new Date(`${monday}T00:00:00`);
    date.setDate(date.getDate() + index);

    const dateString = toDateString(date);

    const slots = weeklySchedules.filter(
      (schedule) => schedule.available_date === dateString
    );

    return {
      day,
      date,
      dateString,
      slots,
    };
  });

  return (
    <div className="dentist-dashboard">

      {/* ========================================
          TOAST MESSAGE
      ======================================== */}

      {toast.show && (
        <div
          style={{
            position: 'fixed',
            top: '25px',
            right: '25px',
            zIndex: 999999,
            display: 'flex',
            alignItems: 'center',
            gap: '11px',
            padding: '15px 20px',
            borderRadius: '11px',
            color: '#ffffff',
            background:
              toast.type === 'success' ? '#16a34a' : '#dc2626',
            boxShadow: '0 8px 25px rgba(0,0,0,0.15)',
            fontSize: '14px',
            fontWeight: 600,
          }}
        >
          <i
            className={
              toast.type === 'success'
                ? 'fa-solid fa-circle-check'
                : 'fa-solid fa-circle-exclamation'
            }
          ></i>

          {toast.message}
        </div>
      )}

      {/* ========================================
          COMPLETE APPOINTMENT MODAL
      ======================================== */}

      {selectedAppointment && (
        <div
          onClick={() => {
            if (!completingId) {
              setSelectedAppointment(null);
            }
          }}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.55)',
            backdropFilter: 'blur(3px)',
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            padding: '20px',
            zIndex: 100000,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: '#ffffff',
              width: '100%',
              maxWidth: '440px',
              borderRadius: '18px',
              padding: '30px',
              boxShadow: '0 20px 60px rgba(0,0,0,0.18)',
              animation: 'dentistModalFadeIn 0.2s ease',
            }}
          >

            {/* MODAL ICON */}
            <div
              style={{
                width: '65px',
                height: '65px',
                borderRadius: '50%',
                background: '#dcfce7',
                color: '#16a34a',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '27px',
                margin: '0 auto 18px',
              }}
            >
              <i className="fa-solid fa-check"></i>
            </div>

            {/* MODAL TITLE */}
            <div style={{ textAlign: 'center' }}>
              <h2
                style={{
                  fontSize: '21px',
                  fontWeight: 700,
                  color: '#0f172a',
                  margin: '0 0 9px',
                }}
              >
                Complete Appointment?
              </h2>

              <p
                style={{
                  fontSize: '14px',
                  color: '#64748b',
                  lineHeight: 1.6,
                  margin: '0 0 22px',
                }}
              >
                Please confirm that this dental appointment
                has been successfully completed.
              </p>
            </div>

            {/* APPOINTMENT DETAILS */}
            <div
              style={{
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: '12px',
                padding: '17px',
                marginBottom: '22px',
              }}
            >
              <p
                style={{
                  fontSize: '11px',
                  fontWeight: 700,
                  color: '#94a3b8',
                  letterSpacing: '0.7px',
                  margin: '0 0 12px',
                }}
              >
                APPOINTMENT DETAILS
              </p>

              <div style={{ marginBottom: '12px' }}>
                <span style={{ fontSize: '12px', color: '#64748b' }}>
                  Patient
                </span>

                <p
                  style={{
                    fontSize: '14px',
                    fontWeight: 600,
                    color: '#0f172a',
                    margin: '3px 0 0',
                  }}
                >
                  {`${selectedAppointment.patient_first_name || ''} ${selectedAppointment.patient_last_name || ''}`.trim() || 'Unknown Patient'}
                </p>
              </div>

              <div style={{ marginBottom: '12px' }}>
                <span style={{ fontSize: '12px', color: '#64748b' }}>
                  Dental Service
                </span>

                <p
                  style={{
                    fontSize: '14px',
                    fontWeight: 600,
                    color: '#0f172a',
                    margin: '3px 0 0',
                  }}
                >
                  {selectedAppointment.service_name ||
                    selectedAppointment.treatment ||
                    'Not specified'}
                </p>
              </div>

              <div
                style={{
                  display: 'flex',
                  gap: '25px',
                  flexWrap: 'wrap',
                }}
              >
                <div>
                  <span style={{ fontSize: '12px', color: '#64748b' }}>
                    Date
                  </span>

                  <p
                    style={{
                      fontSize: '13px',
                      fontWeight: 600,
                      color: '#0f172a',
                      margin: '3px 0 0',
                    }}
                  >
                    {getAppointmentDate(selectedAppointment) || '--'}
                  </p>
                </div>

                <div>
                  <span style={{ fontSize: '12px', color: '#64748b' }}>
                    Time
                  </span>

                  <p
                    style={{
                      fontSize: '13px',
                      fontWeight: 600,
                      color: '#0f172a',
                      margin: '3px 0 0',
                    }}
                  >
                    {formatTime(selectedAppointment.appointment_time)}
                  </p>
                </div>
              </div>
            </div>

            {/* INFORMATION */}
            <div
              style={{
                display: 'flex',
                gap: '9px',
                alignItems: 'flex-start',
                background: '#f0fdf4',
                borderRadius: '9px',
                padding: '11px 12px',
                marginBottom: '23px',
              }}
            >
              <i
                className="fa-solid fa-circle-info"
                style={{
                  color: '#16a34a',
                  marginTop: '2px',
                  fontSize: '14px',
                }}
              ></i>

              <p
                style={{
                  color: '#166534',
                  fontSize: '12px',
                  lineHeight: 1.5,
                  margin: 0,
                }}
              >
                Once confirmed, the appointment status will be
                updated to Completed.
              </p>
            </div>

            {/* ACTION BUTTONS */}
            <div
              style={{
                display: 'flex',
                gap: '10px',
              }}
            >
              <button
                type="button"
                disabled={!!completingId}
                onClick={() => setSelectedAppointment(null)}
                style={{
                  flex: 1,
                  padding: '12px',
                  border: '1px solid #e2e8f0',
                  borderRadius: '9px',
                  background: '#ffffff',
                  color: '#475569',
                  fontSize: '13px',
                  fontWeight: 600,
                  cursor: completingId ? 'not-allowed' : 'pointer',
                  opacity: completingId ? 0.6 : 1,
                }}
              >
                Cancel
              </button>

              <button
                type="button"
                disabled={!!completingId}
                onClick={handleCompleteAppointment}
                style={{
                  flex: 1.4,
                  padding: '12px',
                  border: 'none',
                  borderRadius: '9px',
                  background: completingId ? '#86efac' : '#16a34a',
                  color: '#ffffff',
                  fontSize: '13px',
                  fontWeight: 600,
                  cursor: completingId ? 'not-allowed' : 'pointer',
                  opacity: completingId ? 0.8 : 1,
                }}
              >
                {completingId ? (
                  <>
                    <i className="fa-solid fa-spinner fa-spin"></i>
                    {' '}Updating...
                  </>
                ) : (
                  <>
                    <i className="fa-solid fa-check"></i>
                    {' '}Confirm Completion
                  </>
                )}
              </button>
            </div>

          </div>
        </div>
      )}

      {/* MODAL ANIMATION */}
      <style>
        {`
          @keyframes dentistModalFadeIn {
            from {
              opacity: 0;
              transform: translateY(12px) scale(0.97);
            }
            to {
              opacity: 1;
              transform: translateY(0) scale(1);
            }
          }
        `}
      </style>

      {/* ========================================
          PAGE HEADING
      ======================================== */}

      <div className="dentist-page-heading">
        <div>
          <h1>Dentist Dashboard</h1>
          <p>Manage your appointments and patient care.</p>
        </div>

        <div className="dentist-heading-actions">

          <div className="dentist-notification-container">
            <button
              className="schedule-notification"
              type="button"
              aria-label="Open notifications"
              title="View Notifications"
              onClick={() => navigate('/dentist/notifications')}
            >
              <i className="fa-regular fa-bell"></i>

              {unreadCount > 0 && (
                <span className="dentist-notification-badge">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </button>
          </div>

          <span className="dentist-date">
            <i className="fa-regular fa-calendar"></i>
            {formattedDate}
          </span>

        </div>
      </div>

      {/* ERROR MESSAGE */}
      {error && (
        <p style={{ color: '#dc2626', marginBottom: '15px' }}>
          {error}
        </p>
      )}

      {/* ========================================
          STATISTICS
      ======================================== */}

      <section
        className="dentist-stats-grid"
        style={{
          gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
          gap: '20px',
        }}
      >

        <div
          className={`dentist-stat-card ${
            selectedCard === 'total' ? 'selected-stat-card' : ''
          }`}
          onClick={() => handleCardClick('total')}
          style={{ cursor: 'pointer' }}
        >
          <span>TOTAL TODAY</span>

          <h2>
            {loading ? '...' : `${statistics.total_today} Patients`}
          </h2>

          <p>
            {statistics.total_today > 0
              ? 'Appointments scheduled today'
              : 'No appointments yet'}
          </p>

          <div className="dentist-stat-icon blue">
            <i className="fa-solid fa-users"></i>
          </div>
        </div>

        <div
          className={`dentist-stat-card ${
            selectedCard === 'confirmed' ? 'selected-stat-card' : ''
          }`}
          onClick={() => handleCardClick('confirmed')}
          style={{ cursor: 'pointer' }}
        >
          <span>CONFIRMED</span>

          <h2 className="blue-text">
            {loading ? '...' : `${statistics.confirmed} Patients`}
          </h2>

          <p className="green-text">
            {statistics.confirmed > 0
              ? 'Approved appointments'
              : 'No confirmed appointments'}
          </p>

          <div className="dentist-stat-icon blue">
            <i className="fa-solid fa-calendar-check"></i>
          </div>
        </div>

        <div
          className={`dentist-stat-card ${
            selectedCard === 'pending' ? 'selected-stat-card' : ''
          }`}
          onClick={() => handleCardClick('pending')}
          style={{ cursor: 'pointer' }}
        >
          <span>PENDING</span>

          <h2 style={{ color: '#d97706' }}>
            {loading ? '...' : `${statistics.pending} Patients`}
          </h2>

          <p style={{ color: '#d97706' }}>
            {statistics.pending > 0
              ? 'Awaiting approval'
              : 'No pending appointments'}
          </p>

          <div
            className="dentist-stat-icon"
            style={{
              background: '#fff7ed',
              color: '#f59e0b',
            }}
          >
            <i className="fa-solid fa-clock"></i>
          </div>
        </div>

        <div
          className={`dentist-stat-card ${
            selectedCard === 'weekly' ? 'selected-stat-card' : ''
          }`}
          onClick={() => handleCardClick('weekly')}
          style={{ cursor: 'pointer' }}
        >
          <span>WEEKLY SCHEDULE</span>

          <h2 style={{ color: '#0d9488' }}>
            {loading ? '...' : 'Slots'}
          </h2>

          <p style={{ color: '#64748b' }}>
            Active schedule slots
          </p>

          <div
            className="dentist-stat-icon"
            style={{
              background: '#e6fffb',
              color: '#0d9488',
            }}
          >
            <i className="fa-solid fa-calendar-week"></i>
          </div>
        </div>

      </section>

      {/* ========================================
          WEEKLY SCHEDULE
      ======================================== */}

      {showWeeklySchedule && (
        <section className="dentist-panel">

          <div className="dentist-queue-heading">
            <div>
              <h3>
                <i className="fa-solid fa-calendar-week"></i>
                {' '}Weekly Schedule
              </h3>

              <span className="dentist-date">
                {weeklyDays[0].date.toLocaleDateString('en-US', {
                  month: 'short',
                  day: 'numeric',
                })}
                {' - '}
                {weeklyDays[6].date.toLocaleDateString('en-US', {
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                })}
              </span>
            </div>
          </div>

          {loading ? (
            <p style={{ padding: '25px', color: '#64748b' }}>
              Loading weekly schedule...
            </p>
          ) : (
            <div className="dentist-weekly-schedule-grid">
              {weeklyDays.map((day) => (
                <div
                  className="dentist-weekly-day-card"
                  key={day.dateString}
                >
                  <div className="dentist-weekly-day-heading">
                    <strong>
                      {day.day} {day.date.getDate()}
                    </strong>

                    <span>
                      {day.slots.length > 0 ? 'Slots' : 'Off'}
                    </span>
                  </div>

                  <div className="dentist-weekly-day-slots">
                    {day.slots.length > 0 ? (
                      day.slots.map((slot) => (
                        <div
                          className="dentist-weekly-time-slot"
                          key={slot.schedule_id}
                        >
                          <i className="fa-regular fa-clock"></i>

                          <span>
                            {formatTime(slot.start_time)}
                            {' - '}
                            {formatTime(slot.end_time)}
                          </span>
                        </div>
                      ))
                    ) : (
                      <p>No Availability</p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

        </section>
      )}

      {/* ========================================
          APPOINTMENT QUEUE
      ======================================== */}

      {!showWeeklySchedule && (
        <section className="dentist-panel">

          <div className="dentist-queue-heading">
            <div>
              <h3>
                {filterStatus === 'today'
                  ? "Today's Appointment Queue"
                  : filterStatus === 'all'
                  ? 'All Appointments'
                  : `${formatStatus(filterStatus)} Appointments`}
              </h3>

              <span className="dentist-date">
                <i className="fa-regular fa-calendar"></i>

                {filterStatus === 'today'
                  ? formattedDate
                  : 'View your appointment records'}
              </span>
            </div>

            <label>
              Filter Status:

              <select
                value={filterStatus}
                onChange={(e) => handleFilterChange(e.target.value)}
              >
                <option value="all">All Appointments</option>
                <option value="today">Today</option>
                <option value="pending">Pending</option>
                <option value="confirmed">Confirmed</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </label>
          </div>

          <div className="dentist-table-wrapper">

            <table className="dentist-appointments-table">

              <thead>
                <tr>
                  <th>DATE</th>
                  <th>TIME</th>
                  <th>PATIENT NAME</th>
                  <th>TREATMENT / SERVICE</th>
                  <th>AI BOOKING TRIAGE</th>
                  <th>STATUS</th>
                  <th>QUICK ACTION</th>
                </tr>
              </thead>

              <tbody>

                {loading ? (
                  <tr>
                    <td
                      colSpan="7"
                      style={{
                        textAlign: 'center',
                        padding: '45px',
                      }}
                    >
                      Loading appointments...
                    </td>
                  </tr>
                ) : displayedAppointments.length === 0 ? (
                  <tr>
                    <td
                      colSpan="7"
                      style={{
                        textAlign: 'center',
                        padding: '45px',
                      }}
                    >
                      <i
                        className="fa-regular fa-calendar-xmark"
                        style={{
                          fontSize: '30px',
                          color: '#94a3b8',
                        }}
                      ></i>

                      <p
                        style={{
                          color: '#64748b',
                          marginTop: '12px',
                        }}
                      >
                        {filterStatus === 'today'
                          ? 'No appointments scheduled for today.'
                          : filterStatus === 'all'
                          ? 'No appointments found.'
                          : `No ${formatStatus(filterStatus).toLowerCase()} appointments found.`}
                      </p>

                      <small style={{ color: '#94a3b8' }}>
                        Your appointments will appear here.
                      </small>
                    </td>
                  </tr>
                ) : (
                  displayedAppointments.map((appointment) => (
                    <tr key={appointment.appointment_id}>

                      <td>
                        {getAppointmentDate(appointment) || '--'}
                      </td>

                      <td>
                        {formatTime(appointment.appointment_time)}
                      </td>

                      <td>
                        {`${appointment.patient_first_name || ''} ${appointment.patient_last_name || ''}`.trim() || 'Unknown Patient'}
                      </td>

                      <td>
                        {appointment.service_name ||
                          appointment.treatment ||
                          'Not specified'}
                      </td>

                      <td>
                        {appointment.ai_booking_triage || '--'}
                      </td>

                      <td>
                        <span
                          className={`appointment-status ${appointment.status}`}
                        >
                          {formatStatus(appointment.status)}
                        </span>
                      </td>

                      {/* QUICK ACTION */}
                      <td>
                        {appointment.status === 'approved' ? (
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedAppointment(appointment)
                            }
                            style={{
                              padding: '8px 12px',
                              border: 'none',
                              borderRadius: '7px',
                              background: '#16a34a',
                              color: '#ffffff',
                              fontSize: '12px',
                              fontWeight: 600,
                              cursor: 'pointer',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            <i className="fa-solid fa-check"></i>
                            {' '}Complete
                          </button>
                        ) : appointment.status === 'completed' ? (
                          <span
                            style={{
                              color: '#16a34a',
                              fontSize: '12px',
                              fontWeight: 600,
                            }}
                          >
                            <i className="fa-solid fa-circle-check"></i>
                            {' '}Completed
                          </span>
                        ) : (
                          <span
                            style={{
                              color: '#94a3b8',
                              fontSize: '12px',
                            }}
                          >
                            —
                          </span>
                        )}
                      </td>

                    </tr>
                  ))
                )}

              </tbody>

            </table>

          </div>

        </section>
      )}

    </div>
  );
}

export default DentistDashboard;
