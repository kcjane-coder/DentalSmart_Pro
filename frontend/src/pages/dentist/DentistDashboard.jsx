
import { useEffect, useState } from 'react';

const API = 'http://127.0.0.1:8000/api';

function DentistDashboard() {
  const [appointments, setAppointments] = useState([]);
  const [weeklySchedules, setWeeklySchedules] = useState([]);

  const [statistics, setStatistics] = useState({
    total_today: 0,
    confirmed: 0,
    pending: 0,
    weekly_slots: 0,
  });

  const [filterStatus, setFilterStatus] = useState('all');
  const [selectedCard, setSelectedCard] = useState('total');
  const [showWeeklySchedule, setShowWeeklySchedule] = useState(false);

  const [currentDate, setCurrentDate] = useState(new Date());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // AUTOMATIC DATE UPDATE
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentDate(new Date());
    }, 30000);

    return () => clearInterval(timer);
  }, []);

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
          { method: 'GET', headers }
        );

        const dashboardData = await dashboardResponse.json();

        if (!dashboardResponse.ok) {
          throw new Error(
            dashboardData.message || 'Unable to load dashboard.'
          );
        }

        const schedulesResponse = await fetch(
          `${API}/dentist/schedules`,
          { method: 'GET', headers }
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
    if (status === 'completed') return 'Completed';
    if (status === 'cancelled') return 'Cancelled';

    return status || '--';
  };

  // FILTER APPOINTMENTS
  const filteredAppointments = appointments.filter((appointment) => {
    if (filterStatus === 'all') return true;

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
      setFilterStatus('all');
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

    if (value === 'all') {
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

      {/* PAGE HEADING */}

      <div className="dentist-page-heading">
        <div>
          <h1>Dentist Dashboard</h1>
          <p>Manage your appointments and patient care.</p>
        </div>

        <div className="dentist-heading-actions">
          <button className="schedule-notification" type="button">
            <i className="fa-regular fa-bell"></i>
            <span></span>
          </button>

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

      {/* STATISTICS */}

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
          <h2>{loading ? '...' : `${statistics.total_today} Patients`}</h2>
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

      {/* WEEKLY SCHEDULE ONLY */}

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

      {/* TODAY'S APPOINTMENT QUEUE - HIDDEN WHEN WEEKLY IS OPEN */}

      {!showWeeklySchedule && (
        <section className="dentist-panel">

          <div className="dentist-queue-heading">
            <div>
              <h3>Today's Appointment Queue</h3>

              <span className="dentist-date">
                <i className="fa-regular fa-calendar"></i>
                {formattedDate}
              </span>
            </div>

            <label>
              Filter Status:

              <select
                value={filterStatus}
                onChange={(e) => handleFilterChange(e.target.value)}
              >
                <option value="all">All Appointments</option>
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
                      colSpan="6"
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
                      colSpan="6"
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
                        No appointments available yet.
                      </p>

                      <small style={{ color: '#94a3b8' }}>
                        Patient appointments will appear here once booked.
                      </small>
                    </td>
                  </tr>
                ) : (
                  displayedAppointments.map((appointment) => (
                    <tr key={appointment.appointment_id}>
                      <td>
                        {formatTime(appointment.appointment_time)}
                      </td>

                      <td>
                        {`${appointment.patient_first_name || ''} ${appointment.patient_last_name || ''}`.trim() || 'Unknown Patient'}
                      </td>

                      <td>
                        {appointment.treatment || 'Not specified'}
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

                      <td>
                        {appointment.quick_action || '--'}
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
