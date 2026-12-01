
import React, { useEffect, useState } from "react";

const API = "http://127.0.0.1:8000/api";

const WEEKDAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
];

function parseLocalDate(dateString) {
  if (!dateString) return null;

  const [year, month, day] = dateString.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function getMonday(date) {
  const monday = new Date(date);
  const day = monday.getDay();

  monday.setDate(monday.getDate() - (day === 0 ? 6 : day - 1));
  monday.setHours(0, 0, 0, 0);

  return monday;
}

function getDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function formatDate(date) {
  if (!date) return "N/A";

  return date.toLocaleDateString("en-PH", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

function formatTime(time) {
  if (!time) return "N/A";

  const [hours, minutes] = time.slice(0, 5).split(":");
  const date = new Date();

  date.setHours(Number(hours), Number(minutes), 0, 0);

  return date.toLocaleTimeString("en-PH", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

function StaffSchedules() {
  const [schedules, setSchedules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");

  useEffect(() => {
    fetchSchedules();
  }, []);

  const fetchSchedules = async () => {
    try {
      setLoading(true);
      setError("");

      const token = sessionStorage.getItem("auth_token");

      const response = await fetch(`${API}/staff/schedules`, {
        method: "GET",
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${token}`,
        },
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Failed to load schedules.");
      }

      setSchedules(data.schedules || []);
    } catch (err) {
      setError(err.message || "Something went wrong.");
    } finally {
      setLoading(false);
    }
  };

  const isAvailable = (schedule) =>
    schedule.is_available === true ||
    schedule.is_available === 1 ||
    schedule.is_available === "1";

  // SHOW AVAILABLE SCHEDULES ONLY
  const availableSchedules = schedules.filter(isAvailable);

  // SEARCH BY DENTIST NAME
  const filteredSchedules = availableSchedules.filter((schedule) => {
    const dentistName = schedule.dentist_name || "";

    return dentistName.toLowerCase().includes(search.toLowerCase());
  });

  // GROUP SCHEDULES BY WEEK AND WEEKDAY
  const groupedWeeks = {};

  filteredSchedules.forEach((schedule) => {
    const date = parseLocalDate(schedule.available_date);

    if (!date) return;

    const weekday = date.getDay();

    // Monday to Friday only
    if (weekday === 0 || weekday === 6) return;

    const monday = getMonday(date);
    const weekKey = getDateKey(monday);
    const dayName = WEEKDAYS[weekday - 1];

    if (!groupedWeeks[weekKey]) {
      groupedWeeks[weekKey] = {
        monday,
        days: {},
      };
    }

    if (!groupedWeeks[weekKey].days[dayName]) {
      groupedWeeks[weekKey].days[dayName] = {
        date,
        schedules: [],
      };
    }

    groupedWeeks[weekKey].days[dayName].schedules.push(schedule);
  });

  const weeks = Object.values(groupedWeeks).sort(
    (a, b) => a.monday - b.monday
  );

  // SORT SCHEDULES BY TIME
  weeks.forEach((week) => {
    Object.values(week.days).forEach((day) => {
      day.schedules.sort((a, b) =>
        (a.start_time || "").localeCompare(b.start_time || "")
      );
    });
  });

  return (
    <div className="staff-schedules-page">

      {/* HEADER */}
      <div className="staff-schedules-header">
        <div>
          <h1>Dentist Schedules</h1>
          <p>
            Monitor dentist availability from Monday to Friday.
          </p>
        </div>

        <button
          className="staff-schedule-refresh"
          onClick={fetchSchedules}
          disabled={loading}
        >
          <i className="fa-solid fa-rotate"></i>
          Refresh
        </button>
      </div>

      {/* STATISTICS */}
      <div className="staff-schedule-stats">

        <div className="staff-schedule-stat-card">
          <div className="staff-schedule-stat-icon total">
            <i className="fa-solid fa-calendar-days"></i>
          </div>

          <div>
            <p>Total Schedules</p>
            <h2>{schedules.length}</h2>
          </div>
        </div>

        <div className="staff-schedule-stat-card">
          <div className="staff-schedule-stat-icon available">
            <i className="fa-solid fa-calendar-check"></i>
          </div>

          <div>
            <p>Available Schedules</p>
            <h2>{availableSchedules.length}</h2>
          </div>
        </div>

      </div>

      {/* SCHEDULE PANEL */}
      <div className="staff-schedule-panel">

        <div className="staff-schedule-panel-header">
          <div>
            <h2>Weekly Dentist Schedules</h2>
            <p>
              View dentist names and their available appointment times.
            </p>
          </div>

          <span className="staff-schedule-count">
            {filteredSchedules.length} schedules
          </span>
        </div>

        {/* SEARCH */}
        <div className="staff-schedule-toolbar">

          <div className="staff-schedule-search">
            <i className="fa-solid fa-magnifying-glass"></i>

            <input
              type="text"
              placeholder="Search dentist name..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

        </div>

        {/* CONTENT */}
        {loading ? (
          <div className="staff-schedule-message">
            <i className="fa-solid fa-spinner fa-spin"></i>
            <p>Loading dentist schedules...</p>
          </div>
        ) : error ? (
          <div className="staff-schedule-message error">
            <i className="fa-solid fa-circle-exclamation"></i>
            <p>{error}</p>

            <button onClick={fetchSchedules}>
              Try Again
            </button>
          </div>
        ) : weeks.length === 0 ? (
          <div className="staff-schedule-message">
            <i className="fa-regular fa-calendar"></i>
            <h3>No schedules found</h3>
            <p>
              No available Monday to Friday schedules match your search.
            </p>
          </div>
        ) : (
          <div className="staff-week-list">

            {weeks.map((week, weekIndex) => {
              const friday = new Date(week.monday);
              friday.setDate(friday.getDate() + 4);

              return (
                <div
                  className="staff-week-container"
                  key={weekIndex}
                >

                  {/* WEEK HEADER */}
                  <div className="staff-week-heading">
                    <h3>
                      <i className="fa-solid fa-calendar-week"></i>
                      Week of {formatDate(week.monday)}
                    </h3>

                    <span>
                      {formatDate(week.monday)} - {formatDate(friday)}
                    </span>
                  </div>

                  {/* WEEKDAYS */}
                  <div className="staff-week-grid">

                    {WEEKDAYS.map((dayName, dayIndex) => {
                      const dayData = week.days[dayName];

                      const dayDate = new Date(week.monday);
                      dayDate.setDate(dayDate.getDate() + dayIndex);

                      const daySchedules = dayData?.schedules || [];

                      return (
                        <div
                          className="staff-day-container"
                          key={dayName}
                        >

                          {/* DAY HEADER */}
                          <div className="staff-day-header">
                            <h4>{dayName}</h4>

                            <span>
                              {formatDate(dayDate)}
                            </span>
                          </div>

                          {/* DAY SCHEDULES */}
                          <div className="staff-day-content">

                            {daySchedules.length === 0 ? (
                              <div className="staff-no-day-schedule">
                                <i className="fa-regular fa-calendar"></i>
                                <span>No Availability</span>
                              </div>
                            ) : (
                              daySchedules.map((schedule) => (
                                <div
                                  className="staff-day-schedule-card"
                                  key={schedule.schedule_id}
                                >

                                  {/* DENTIST NAME */}
                                  <div className="staff-day-dentist">
                                    <div className="staff-dentist-icon">
                                      <i className="fa-solid fa-user-doctor"></i>
                                    </div>

                                    <div className="staff-dentist-info">
                                      <small>Dentist</small>

                                      <strong>
                                        {schedule.dentist_name || "Unknown Dentist"}
                                      </strong>
                                    </div>
                                  </div>

                                  {/* AVAILABLE TIME */}
                                  <div className="staff-day-schedule-time">
                                    <i className="fa-regular fa-clock"></i>

                                    <span>
                                      {formatTime(schedule.start_time)}
                                      {" - "}
                                      {formatTime(schedule.end_time)}
                                    </span>
                                  </div>

                                  <div className="staff-available-label">
                                    <i className="fa-solid fa-circle-check"></i>
                                    Available
                                  </div>

                                </div>
                              ))
                            )}

                          </div>
                        </div>
                      );
                    })}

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

export default StaffSchedules;
