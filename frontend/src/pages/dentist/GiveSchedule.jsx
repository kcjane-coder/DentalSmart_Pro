
import React, { useEffect, useState } from "react";

const API_URL = "http://127.0.0.1:8000/api";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function getMonday(date) {
  const result = new Date(date);
  const day = result.getDay();
  const difference = day === 0 ? -6 : 1 - day;

  result.setDate(result.getDate() + difference);
  result.setHours(0, 0, 0, 0);

  return result;
}

function formatDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function parseLocalDate(dateString) {
  if (!dateString) return null;

  const [year, month, day] = dateString.split("-").map(Number);

  return new Date(year, month - 1, day);
}

function formatTime(time) {
  if (!time) return "";

  const [hours, minutes] = time.slice(0, 5).split(":");
  const hour = Number(hours);
  const period = hour >= 12 ? "PM" : "AM";
  const displayHour = hour % 12 || 12;

  return `${String(displayHour).padStart(2, "0")}:${minutes} ${period}`;
}

function GiveSchedule() {
  const [weekStart, setWeekStart] = useState(() => getMonday(new Date()));

  const [schedules, setSchedules] = useState([]);

  const [timeRanges, setTimeRanges] = useState([
    { start: "09:00", end: "12:00" },
  ]);

  const [selectedDays, setSelectedDays] = useState(["Mon", "Fri"]);
  const [slotOption, setSlotOption] = useState("replace");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  // CUSTOM REMOVE CONFIRMATION
  const [selectedSlot, setSelectedSlot] = useState(null);

  const token = sessionStorage.getItem("auth_token");

  // =====================================
  // GET SCHEDULES FROM DATABASE
  // =====================================

  const loadSchedules = async () => {
    try {
      setLoading(true);

      const response = await fetch(`${API_URL}/dentist/schedules`, {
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
      setError("");
    } catch (err) {
      setError(err.message || "Unable to load schedules.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSchedules();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // =====================================
  // API REQUEST HELPER
  // =====================================

  const sendRequest = async (url, method, body = null) => {
    const options = {
      method,
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
      },
    };

    if (body) {
      options.headers["Content-Type"] = "application/json";
      options.body = JSON.stringify(body);
    }

    const response = await fetch(url, options);

    let data = {};

    try {
      data = await response.json();
    } catch {
      data = {};
    }

    if (!response.ok) {
      const validationMessage = data.errors
        ? Object.values(data.errors).flat().join(" ")
        : "";

      throw new Error(
        validationMessage || data.message || "Something went wrong."
      );
    }

    return data;
  };

  // =====================================
  // CHECK PAST DATE
  // =====================================

  const isPastDate = (dateString) => {
    return dateString < formatDate(new Date());
  };

  // =====================================
  // ADD TIME RANGE
  // =====================================

  const addTimeRange = () => {
    setTimeRanges((previous) => [
      ...previous,
      { start: "13:00", end: "17:00" },
    ]);
  };

  // =====================================
  // REMOVE TIME RANGE FROM FORM
  // =====================================

  const removeTimeRange = (index) => {
    setTimeRanges((previous) =>
      previous.filter((_, i) => i !== index)
    );
  };

  // =====================================
  // UPDATE TIME RANGE
  // =====================================

  const updateTimeRange = (index, field, value) => {
    setTimeRanges((previous) =>
      previous.map((range, i) =>
        i === index ? { ...range, [field]: value } : range
      )
    );
  };

  // =====================================
  // VALIDATE TIME RANGES
  // =====================================

  const validateTimeRanges = () => {
    if (timeRanges.length === 0) {
      return "Please add at least one time range.";
    }

    for (let i = 0; i < timeRanges.length; i++) {
      const range = timeRanges[i];

      if (!range.start || !range.end) {
        return `Please complete Time Range ${i + 1}.`;
      }

      if (range.end <= range.start) {
        return `End time must be later than start time in Time Range ${i + 1}.`;
      }
    }

    const sortedRanges = [...timeRanges].sort((a, b) =>
      a.start.localeCompare(b.start)
    );

    for (let i = 1; i < sortedRanges.length; i++) {
      if (sortedRanges[i].start < sortedRanges[i - 1].end) {
        return "Your selected time ranges must not overlap.";
      }
    }

    return null;
  };

  // =====================================
  // CHECK OVERLAP WITH EXISTING SCHEDULES
  // =====================================

  const hasOverlap = (existingSlots, newRange) => {
    return existingSlots.some((schedule) => {
      const existingStart = schedule.start_time.slice(0, 5);
      const existingEnd = schedule.end_time.slice(0, 5);

      return (
        newRange.start < existingEnd &&
        newRange.end > existingStart
      );
    });
  };

  // =====================================
  // WEEKLY SCHEDULE DATA
  // =====================================

  const weeklyDays = DAYS.map((day, index) => {
    const date = new Date(weekStart);
    date.setDate(weekStart.getDate() + index);

    const dateString = formatDate(date);

    const daySchedules = schedules
      .filter(
        (schedule) =>
          schedule.available_date === dateString &&
          Number(schedule.is_available) === 1
      )
      .sort((a, b) => a.start_time.localeCompare(b.start_time));

    return {
      day,
      date,
      dateString,
      slots: daySchedules,
    };
  });

  const firstDate = weeklyDays[0]?.date;
  const lastDate = weeklyDays[6]?.date;

  const weekLabel =
    firstDate && lastDate
      ? `${firstDate.toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
        })} - ${lastDate.toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
          year: "numeric",
        })}`
      : "";

  // =====================================
  // SELECT / DESELECT DAYS
  // =====================================

  const toggleDay = (day) => {
    setSelectedDays((previous) =>
      previous.includes(day)
        ? previous.filter((item) => item !== day)
        : [...previous, day]
    );
  };

  // =====================================
  // QUICK DAY SELECTION
  // =====================================

  const selectWeekdays = () => {
    setSelectedDays(["Mon", "Tue", "Wed", "Thu", "Fri"]);
  };

  const selectMondayFriday = () => {
    setSelectedDays(["Mon", "Fri"]);
  };

  const clearDays = () => {
    setSelectedDays([]);
  };

  // =====================================
  // QUICK TIME PRESETS
  // =====================================

  const applyMorningPreset = () => {
    setTimeRanges([{ start: "09:00", end: "12:00" }]);
    setSelectedDays(["Mon", "Tue", "Wed", "Thu", "Fri"]);
  };

  const applyMondayFridayPreset = () => {
    setTimeRanges([{ start: "09:00", end: "12:00" }]);
    setSelectedDays(["Mon", "Fri"]);
  };

  // =====================================
  // APPLY TIME RANGES TO SELECTED DAYS
  // =====================================

  const applySlotsToDays = async () => {
    if (!token) {
      setError("Your login session has expired. Please log in again.");
      setMessage("");
      return;
    }

    if (selectedDays.length === 0) {
      setError("Please select at least one day.");
      setMessage("");
      return;
    }

    const validationError = validateTimeRanges();

    if (validationError) {
      setError(validationError);
      setMessage("");
      return;
    }

    const selectedDates = weeklyDays.filter((day) =>
      selectedDays.includes(day.day)
    );

    const validDates = selectedDates.filter(
      (day) => !isPastDate(day.dateString)
    );

    if (validDates.length === 0) {
      setError(
        "The selected days are in the past. Please choose future dates."
      );
      setMessage("");
      return;
    }

    setSaving(true);
    setError("");
    setMessage("");

    let savedCount = 0;
    let skippedCount = 0;

    try {
      for (const day of validDates) {
        let existingSlots = schedules.filter(
          (schedule) =>
            schedule.available_date === day.dateString &&
            Number(schedule.is_available) === 1
        );

        // REPLACE EXISTING SLOTS
        if (slotOption === "replace") {
          for (const schedule of existingSlots) {
            await sendRequest(
              `${API_URL}/dentist/schedules/${schedule.schedule_id}`,
              "DELETE"
            );
          }

          existingSlots = [];
        }

        // SAVE EACH TIME RANGE
        for (const range of timeRanges) {
          const duplicate = existingSlots.some(
            (schedule) =>
              schedule.start_time.slice(0, 5) === range.start &&
              schedule.end_time.slice(0, 5) === range.end
          );

          if (duplicate) {
            skippedCount++;
            continue;
          }

          if (hasOverlap(existingSlots, range)) {
            throw new Error(
              `${day.day}: ${formatTime(range.start)} - ${formatTime(
                range.end
              )} overlaps with an existing slot.`
            );
          }

          await sendRequest(`${API_URL}/dentist/schedules`, "POST", {
            available_date: day.dateString,
            start_time: range.start,
            end_time: range.end,
            is_available: true,
          });

          existingSlots.push({
            start_time: range.start,
            end_time: range.end,
            is_available: 1,
          });

          savedCount++;
        }
      }

      await loadSchedules();

      if (savedCount > 0) {
        setMessage(
          `${savedCount} time slot(s) saved successfully.` +
            (skippedCount > 0
              ? ` ${skippedCount} duplicate slot(s) skipped.`
              : "")
        );
      } else {
        setMessage("The selected time slots already exist.");
      }
    } catch (err) {
      setError(err.message || "Failed to save schedule.");
      await loadSchedules();
    } finally {
      setSaving(false);
    }
  };

  // =====================================
  // OPEN REMOVE CONFIRMATION MODAL
  // =====================================

  const removeSlot = (slot) => {
    if (saving) return;

    setSelectedSlot(slot);
    setError("");
    setMessage("");
  };

  // =====================================
  // CANCEL REMOVE
  // =====================================

  const cancelRemoveSlot = () => {
    if (saving) return;

    setSelectedSlot(null);
  };

  // =====================================
  // CONFIRM REMOVE AVAILABILITY
  // =====================================

  const confirmRemoveSlot = async () => {
    if (!selectedSlot || saving) return;

    if (!token) {
      setError("Your login session has expired. Please log in again.");
      setSelectedSlot(null);
      return;
    }

    setSaving(true);
    setError("");
    setMessage("");

    try {
      await sendRequest(
        `${API_URL}/dentist/schedules/${selectedSlot.schedule_id}`,
        "DELETE"
      );

      setSelectedSlot(null);

      await loadSchedules();

      setMessage("Availability slot removed successfully.");
    } catch (err) {
      setError(err.message || "Failed to remove availability.");
    } finally {
      setSaving(false);
    }
  };

  // =====================================
  // WEEK NAVIGATION
  // =====================================

  const changeWeek = (amount) => {
    setWeekStart((previous) => {
      const next = new Date(previous);
      next.setDate(next.getDate() + amount * 7);
      return next;
    });
  };

  const goToToday = () => {
    setWeekStart(getMonday(new Date()));
  };

  // =====================================
  // RENDER
  // =====================================

  return (
    <div className="give-schedule-page">

      {/* PAGE HEADER */}
      <div className="give-schedule-header">
        <div>
          <h1>Set Availability</h1>
          <p>
            Configure daily availability time windows for patient appointments.
          </p>
        </div>
      </div>

      {/* STATUS MESSAGES */}
      {message && (
        <div className="schedule-success-message">
          <i className="fa-solid fa-circle-check"></i>
          {message}
        </div>
      )}

      {error && (
        <div className="schedule-error-message">
          <i className="fa-solid fa-circle-exclamation"></i>
          {error}
        </div>
      )}

      {/* SET AVAILABILITY FORM */}
      <section className="availability-panel">

        <div className="availability-panel-heading">
          <div>
            <h2>Set Availability Schedule</h2>
            <p>
              Select multiple time ranges and choose which days they apply to.
            </p>
          </div>

          <div className="quick-presets">
            <span>Quick Preset:</span>

            <button
              type="button"
              onClick={applyMorningPreset}
              disabled={saving}
            >
              Mon-Fri 9AM-12PM
            </button>

            <button
              type="button"
              className="preset-blue"
              onClick={applyMondayFridayPreset}
              disabled={saving}
            >
              Mon &amp; Fri 9AM-12PM
            </button>
          </div>
        </div>

        <div className="availability-form-row">

          {/* MULTIPLE TIME RANGES */}
          <div className="availability-field">
            <h3>1. SELECT TIME RANGE</h3>

            <div className="time-ranges-list">
              {timeRanges.map((range, index) => (
                <div className="time-range-item" key={index}>

                  <div className="time-range-label">
                    <span>Time Range {index + 1}</span>

                    {timeRanges.length > 1 && (
                      <button
                        type="button"
                        className="remove-time-range-button"
                        onClick={() => removeTimeRange(index)}
                        title="Remove time range"
                        disabled={saving}
                      >
                        <i className="fa-solid fa-xmark"></i>
                      </button>
                    )}
                  </div>

                  <div className="time-inputs">
                    <input
                      type="time"
                      value={range.start}
                      onChange={(e) =>
                        updateTimeRange(index, "start", e.target.value)
                      }
                      disabled={saving}
                    />

                    <span>to</span>

                    <input
                      type="time"
                      value={range.end}
                      onChange={(e) =>
                        updateTimeRange(index, "end", e.target.value)
                      }
                      disabled={saving}
                    />
                  </div>

                </div>
              ))}
            </div>

            <button
              type="button"
              className="add-time-range-button"
              onClick={addTimeRange}
              disabled={saving}
            >
              <i className="fa-solid fa-plus-circle"></i>
              Add Time Range
            </button>
          </div>

          {/* SELECT DAYS */}
          <div className="availability-field days-field">
            <h3>2. SELECT DAYS</h3>

            <div className="day-selection">
              {DAYS.map((day) => (
                <button
                  type="button"
                  key={day}
                  onClick={() => toggleDay(day)}
                  disabled={saving}
                  className={
                    selectedDays.includes(day)
                      ? "day-option selected"
                      : "day-option"
                  }
                >
                  {day}
                </button>
              ))}
            </div>
          </div>

        </div>

        {/* DAY SHORTCUTS */}
        <div className="day-shortcuts">
          <button
            type="button"
            onClick={selectMondayFriday}
            disabled={saving}
          >
            Mon &amp; Fri
          </button>

          <span>|</span>

          <button
            type="button"
            onClick={selectWeekdays}
            disabled={saving}
          >
            Weekdays
          </button>

          <span>|</span>

          <button
            type="button"
            className="clear-days"
            onClick={clearDays}
            disabled={saving}
          >
            Clear
          </button>
        </div>

        {/* APPLY OPTIONS */}
        <div className="availability-bottom">

          <div className="slot-options">
            <label>
              <input
                type="radio"
                name="slot-option"
                checked={slotOption === "replace"}
                onChange={() => setSlotOption("replace")}
                disabled={saving}
              />
              Replace existing slots on selected days
            </label>

            <label>
              <input
                type="radio"
                name="slot-option"
                checked={slotOption === "add"}
                onChange={() => setSlotOption("add")}
                disabled={saving}
              />
              Add to existing slots
            </label>
          </div>

          <button
            type="button"
            className="apply-slots-button"
            onClick={applySlotsToDays}
            disabled={saving}
          >
            <i className="fa-solid fa-check"></i>
            {saving ? "Saving..." : "Apply Slots to Days"}
          </button>

        </div>
      </section>

      {/* CURRENT WEEKLY SCHEDULE */}
      <section className="weekly-schedule-panel">

        <div className="weekly-schedule-heading">

          <div className="weekly-title">
            <h2>
              <i className="fa-solid fa-calendar-days"></i>
              Current Weekly Schedule
            </h2>

            <p>
              Visual calendar strip of defined availability for the current week.
            </p>
          </div>

          <div className="weekly-actions">

            <div className="week-navigation">

              <button
                type="button"
                className="week-arrow"
                onClick={() => changeWeek(-1)}
                title="Previous week"
              >
                <i className="fa-solid fa-chevron-left"></i>
              </button>

              <button
                type="button"
                className="today-button"
                onClick={goToToday}
              >
                Today
              </button>

              <strong>{weekLabel}</strong>

              <button
                type="button"
                className="week-arrow"
                onClick={() => changeWeek(1)}
                title="Next week"
              >
                <i className="fa-solid fa-chevron-right"></i>
              </button>

            </div>

            <button
              type="button"
              className="save-schedule-button"
              onClick={applySlotsToDays}
              disabled={saving}
            >
              <i className="fa-solid fa-floppy-disk"></i>
              {saving ? "Saving..." : "Save Schedule"}
            </button>

          </div>
        </div>

        {/* WEEKLY DAY CARDS */}
        {loading ? (
          <p className="schedule-loading">
            <i className="fa-solid fa-spinner fa-spin"></i>
            {" "}Loading schedules...
          </p>
        ) : (
          <div className="weekly-days-grid">

            {weeklyDays.map((day) => {
              const isToday =
                day.dateString === formatDate(new Date());

              return (
                <div
                  className={`weekly-day-card ${
                    isToday ? "active-day" : ""
                  }`}
                  key={day.dateString}
                >

                  <div className="weekly-day-top">
                    <div>
                      <h3>
                        {day.day} {day.date.getDate()}
                      </h3>

                      <span>
                        {day.date.toLocaleDateString("en-US", {
                          month: "short",
                        })}
                      </span>
                    </div>

                    <span
                      className={
                        day.slots.length > 0
                          ? "slot-count"
                          : "slot-count off"
                      }
                    >
                      {day.slots.length > 0
                        ? `${day.slots.length} ${
                            day.slots.length === 1 ? "Slot" : "Slots"
                          }`
                        : "Off"}
                    </span>
                  </div>

                  <div className="weekly-day-divider"></div>

                  <div className="weekly-slots">
                    {day.slots.length > 0 ? (
                      day.slots.map((slot) => (
                        <div
                          className="weekly-time-slot"
                          key={slot.schedule_id}
                        >
                          <span>
                            {formatTime(slot.start_time)} -{" "}
                            {formatTime(slot.end_time)}
                          </span>

                          <button
                            type="button"
                            onClick={() => removeSlot(slot)}
                            disabled={saving}
                            title="Remove availability"
                            aria-label="Remove availability"
                          >
                            <i className="fa-solid fa-xmark"></i>
                          </button>
                        </div>
                      ))
                    ) : (
                      <p className="no-availability">
                        No Availability (Off)
                      </p>
                    )}
                  </div>

                </div>
              );
            })}

          </div>
        )}
      </section>

      {/* =====================================
          REMOVE AVAILABILITY CONFIRMATION MODAL
      ===================================== */}

      {selectedSlot && (
        <div
          className="schedule-modal-overlay"
          onClick={cancelRemoveSlot}
        >
          <div
            className="schedule-confirm-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="schedule-modal-title"
            onClick={(e) => e.stopPropagation()}
          >

            <div className="schedule-modal-icon">
              <i className="fa-solid fa-calendar-xmark"></i>
            </div>

            <h2 id="schedule-modal-title">
              Remove Availability?
            </h2>

            <p className="schedule-modal-description">
              Are you sure you want to remove this availability?
              This time slot will no longer be available for patient appointments.
            </p>

            <div className="schedule-modal-details">

              <div>
                <i className="fa-solid fa-calendar-day"></i>

                <span>
                  {parseLocalDate(
                    selectedSlot.available_date
                  )?.toLocaleDateString("en-PH", {
                    weekday: "long",
                    month: "long",
                    day: "numeric",
                    year: "numeric",
                  })}
                </span>
              </div>

              <div>
                <i className="fa-regular fa-clock"></i>

                <span>
                  {formatTime(selectedSlot.start_time)} -{" "}
                  {formatTime(selectedSlot.end_time)}
                </span>
              </div>

            </div>

           

            <div className="schedule-modal-actions">

              <button
                type="button"
                className="schedule-modal-cancel"
                onClick={cancelRemoveSlot}
                disabled={saving}
              >
                Cancel
              </button>

              <button
                type="button"
                className="schedule-modal-remove"
                onClick={confirmRemoveSlot}
                disabled={saving}
              >
                {saving ? (
                  <>
                    <i className="fa-solid fa-spinner fa-spin"></i>
                    Removing...
                  </>
                ) : (
                  <>
                    <i className="fa-solid fa-trash"></i>
                    Remove Availability
                  </>
                )}
              </button>

            </div>

          </div>
        </div>
      )}

    </div>
  );
}

export default GiveSchedule;
