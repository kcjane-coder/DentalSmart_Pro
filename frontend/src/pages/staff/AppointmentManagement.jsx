
import React, { useEffect, useMemo, useState } from "react";
import "../../App.css";

const API = "http://127.0.0.1:8000/api";

const SearchIcon = () => (
  <svg viewBox="0 0 24 24">
    <circle cx="10.8" cy="10.8" r="6.8" />
    <path d="m16 16 5 5" />
  </svg>
);

const PlusIcon = () => (
  <svg viewBox="0 0 24 24">
    <path d="M12 5v14M5 12h14" />
  </svg>
);

const EditIcon = () => (
  <svg viewBox="0 0 24 24">
    <path d="M14 4h5a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-5M4 16.5V20h3.5L18 9.5 14.5 6 4 16.5Z" />
  </svg>
);

const TrashIcon = () => (
  <svg viewBox="0 0 24 24">
    <path d="M4 7h16M10 11v6m4-6v6M6 7l1 13h10l1-13M9 7V4h6v3" />
  </svg>
);

function getToken() {
  return (
    sessionStorage.getItem("auth_token") ||
    sessionStorage.getItem("token")
  );
}

async function apiRequest(url, options = {}) {
  const token = getToken();

  const response = await fetch(`${API}${url}`, {
    ...options,
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const validationErrors = data.errors
      ? Object.values(data.errors).flat().join(" ")
      : "";

    throw new Error(
      validationErrors || data.message || "Something went wrong."
    );
  }

  return data;
}

function getArray(data, keys = []) {
  if (Array.isArray(data)) return data;

  for (const key of keys) {
    if (Array.isArray(data?.[key])) return data[key];
    if (Array.isArray(data?.data?.[key])) return data.data[key];
  }

  if (Array.isArray(data?.data)) return data.data;

  return [];
}

function formatTime(time) {
  if (!time) return "";

  const [hourString, minute] = time.split(":");
  const hour = Number(hourString);
  const suffix = hour >= 12 ? "PM" : "AM";
  const displayHour = hour % 12 || 12;

  return `${String(displayHour).padStart(2, "0")}:${minute} ${suffix}`;
}

function toTimeInput(time) {
  if (!time) return "";
  return time.slice(0, 5);
}

function getStatusLabel(status) {
  const value = String(status || "").toLowerCase();

  const labels = {
    pending: "Pending",
    approved: "Approved",
    completed: "Completed",
    cancelled: "Cancelled",
  };

  return labels[value] || value;
}

function getPersonName(firstName, lastName, fallback = "") {
  return `${firstName || ""} ${lastName || ""}`.trim() || fallback;
}

function AppointmentManagement() {
  const [appointments, setAppointments] = useState([]);
  const [patients, setPatients] = useState([]);
  const [schedules, setSchedules] = useState([]);

  const [status, setStatus] = useState("All");
  const [date, setDate] = useState("");
  const [search, setSearch] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [showModal, setShowModal] = useState(false);
  const [editingAppointment, setEditingAppointment] = useState(null);

  const [form, setForm] = useState({
    patient_id: "",
    schedule_id: "",
    appointment_time: "",
    status: "pending",
  });

  // ========================================
  // LOAD APPOINTMENTS, PATIENTS, SCHEDULES
  // ========================================

  const loadData = async () => {
    setLoading(true);
    setError("");

    try {
      const [appointmentResponse, patientResponse, scheduleResponse] =
        await Promise.all([
          apiRequest("/staff/appointments"),
          apiRequest("/staff/patients"),
          apiRequest("/staff/schedules"),
        ]);

      const appointmentList = getArray(appointmentResponse, [
        "appointments",
      ]);

      const patientList = getArray(patientResponse, ["patients"]);

      const scheduleList = getArray(scheduleResponse, ["schedules"]);

      setAppointments(
        appointmentList.map((item) => ({
          ...item,
          id: item.appointment_id,
          patient: getPersonName(
            item.patient_first_name,
            item.patient_last_name,
            item.patient_name || item.patient?.name || "Unknown Patient"
          ),
          doctor: getPersonName(
            item.dentist_first_name,
            item.dentist_last_name,
            item.dentist_name || "Unknown Dentist"
          ),
          date: item.appointment_date,
          time: formatTime(item.appointment_time),
          rawTime: toTimeInput(item.appointment_time),
          status: getStatusLabel(item.status),
          rawStatus: String(item.status || "").toLowerCase(),
        }))
      );

      setPatients(
        patientList.map((item) => ({
          ...item,
          id: item.patient_id,
          name: getPersonName(
            item.first_name || item.user?.first_name,
            item.last_name || item.user?.last_name,
            item.name ||
              getPersonName(
                item.user?.first_name,
                item.user?.last_name,
                `Patient #${item.patient_id}`
              )
          ),
        }))
      );

      setSchedules(
        scheduleList.map((item) => ({
          ...item,
          id: item.schedule_id,
          dentist: item.dentist_name ||
            getPersonName(item.first_name, item.last_name, "Dentist"),
          date: item.available_date,
          available: Number(item.is_available) === 1,
        }))
      );
    } catch (err) {
      setError(err.message || "Unable to load appointment records.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // ========================================
  // FILTER APPOINTMENTS
  // ========================================

  const filtered = useMemo(() => {
    return appointments.filter((appointment) => {
      const matchesStatus =
        status === "All" ||
        appointment.status.toLowerCase() === status.toLowerCase();

      const matchesDate =
        !date || appointment.date === date;

      const matchesSearch =
        !search ||
        `${appointment.patient} ${appointment.doctor} ${appointment.id}`
          .toLowerCase()
          .includes(search.toLowerCase());

      return matchesStatus && matchesDate && matchesSearch;
    });
  }, [appointments, status, date, search]);

  // ========================================
  // SCHEDULE AND AVAILABLE TIME SLOTS
  // ========================================

  const selectedSchedule = schedules.find(
    (item) => String(item.id) === String(form.schedule_id)
  );

  const availableSlots = useMemo(() => {
    if (!selectedSchedule) return [];

    const start = toTimeInput(selectedSchedule.start_time);
    const end = toTimeInput(selectedSchedule.end_time);

    if (!start || !end) return [];

    const [startHour, startMinute] = start.split(":").map(Number);
    const [endHour, endMinute] = end.split(":").map(Number);

    let current = startHour * 60 + startMinute;
    const endMinutes = endHour * 60 + endMinute;

    const slots = [];

    while (current + 15 <= endMinutes) {
      const hour = Math.floor(current / 60);
      const minute = current % 60;

      const timeValue =
        `${String(hour).padStart(2, "0")}:` +
        `${String(minute).padStart(2, "0")}`;

      const alreadyBooked = appointments.some((appointment) => {
        if (appointment.rawStatus === "cancelled") return false;

        if (
          editingAppointment &&
          String(appointment.id) === String(editingAppointment.id)
        ) {
          return false;
        }

        return (
          String(appointment.schedule_id) ===
            String(selectedSchedule.id) &&
          appointment.date === selectedSchedule.date &&
          appointment.rawTime === timeValue
        );
      });

      if (!alreadyBooked) {
        slots.push({
          value: timeValue,
          label: formatTime(timeValue),
        });
      }

      current += 15;
    }

    return slots;
  }, [selectedSchedule, appointments, editingAppointment]);

  // ========================================
  // OPEN ADD MODAL
  // ========================================

  const openAddModal = () => {
    setEditingAppointment(null);
    setError("");
    setSuccess("");

    setForm({
      patient_id: "",
      schedule_id: "",
      appointment_time: "",
      status: "pending",
    });

    setShowModal(true);
  };

  // ========================================
  // OPEN EDIT MODAL
  // ========================================

  const editAppointment = (appointment) => {
    setEditingAppointment(appointment);
    setError("");
    setSuccess("");

    setForm({
      patient_id: String(appointment.patient_id || ""),
      schedule_id: String(appointment.schedule_id || ""),
      appointment_time: appointment.rawTime || "",
      status: appointment.rawStatus || "pending",
    });

    setShowModal(true);
  };

  // ========================================
  // FORM INPUT HANDLER
  // ========================================

  const handleFormChange = (field, value) => {
    setForm((previous) => ({
      ...previous,
      [field]: value,
      ...(field === "schedule_id" ? { appointment_time: "" } : {}),
    }));
  };

  // ========================================
  // SAVE APPOINTMENT
  // ========================================

  const saveAppointment = async (event) => {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (!form.patient_id) {
      setError("Please select a patient.");
      return;
    }

    if (!form.schedule_id || !selectedSchedule) {
      setError("Please select a dentist schedule.");
      return;
    }

    if (!form.appointment_time) {
      setError("Please select an available time slot.");
      return;
    }

    if (
      !availableSlots.some(
        (slot) => slot.value === form.appointment_time
      ) &&
      !editingAppointment
    ) {
      setError("That time slot is no longer available.");
      return;
    }

    const payload = {
      patient_id: Number(form.patient_id),
      schedule_id: Number(form.schedule_id),
      appointment_date: selectedSchedule.date,
      appointment_time: form.appointment_time,
    };

    setSaving(true);

    try {
      if (editingAppointment) {
        await apiRequest(
          `/staff/appointments/${editingAppointment.id}`,
          {
            method: "PATCH",
            body: JSON.stringify({
              ...payload,
              status: form.status,
            }),
          }
        );

        setSuccess("Appointment updated successfully.");
      } else {
        await apiRequest("/staff/appointments", {
          method: "POST",
          body: JSON.stringify(payload),
        });

        setSuccess("Appointment added successfully.");
      }

      setShowModal(false);
      setEditingAppointment(null);
      await loadData();
    } catch (err) {
      setError(err.message || "Unable to save appointment.");
    } finally {
      setSaving(false);
    }
  };

  // ========================================
  // CHANGE STATUS
  // ========================================

  const changeStatus = async (appointment) => {
    const currentStatus = appointment.rawStatus;

    const nextStatus =
      currentStatus === "pending"
        ? "approved"
        : currentStatus === "approved"
        ? "completed"
        : currentStatus === "completed"
        ? "pending"
        : "pending";

    const confirmed = window.confirm(
      `Change ${appointment.patient}'s appointment status to ${getStatusLabel(nextStatus)}?`
    );

    if (!confirmed) return;

    try {
      await apiRequest(`/staff/appointments/${appointment.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus }),
      });

      await loadData();
    } catch (err) {
      setError(err.message || "Unable to update appointment status.");
    }
  };

  // ========================================
  // CANCEL APPOINTMENT
  // ========================================

  const cancelAppointment = async (appointment) => {
    if (appointment.rawStatus === "cancelled") {
      setError("This appointment is already cancelled.");
      return;
    }

    const confirmed = window.confirm(
      `Cancel the appointment for ${appointment.patient}?`
    );

    if (!confirmed) return;

    try {
      await apiRequest(`/staff/appointments/${appointment.id}`, {
        method: "DELETE",
      });

      await loadData();
    } catch (err) {
      setError(err.message || "Unable to cancel appointment.");
    }
  };

  return (
    <div className="appointment-management">
      <main className="am-content">
        <div className="am-title-row">
          <div>
            <h1>Appointment Management</h1>
            <p>
              Schedule, update, and manage patient appointments.
            </p>
          </div>

          <button
            className="am-add-button"
            type="button"
            onClick={openAddModal}
          >
            <PlusIcon />
            Add New Appointment
          </button>
        </div>

        {error && !showModal && (
          <div className="am-alert am-alert-error">{error}</div>
        )}

        {success && (
          <div className="am-alert am-alert-success">{success}</div>
        )}

        <div className="staff-search">
          <SearchIcon />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search patients, dentists, or appointment ID."
          />
        </div>

        <section className="am-filterbar">
          <div className="am-status-tabs">
            <span>STATUS:</span>

            {[
              "All",
              "Pending",
              "Approved",
              "Completed",
              "Cancelled",
            ].map((item) => (
              <button
                key={item}
                type="button"
                className={status === item ? "selected" : ""}
                onClick={() => setStatus(item)}
              >
                {item}
              </button>
            ))}
          </div>

          <input
            className="am-date-input"
            type="date"
            value={date}
            onChange={(event) => setDate(event.target.value)}
            aria-label="Appointment date"
          />

          <button
            type="button"
            className="am-clear-date"
            onClick={() => setDate("")}
          >
            Clear date
          </button>
        </section>

        <section className="am-table-wrap">
          <div className="am-table-scroll">
            <table className="am-table">
              <thead>
                <tr>
                  <th>Patient</th>
                  <th>Date &amp; Time</th>
                  <th>Dentist</th>
                  <th>Status</th>
                  <th className="am-actions-head">Actions</th>
                </tr>
              </thead>

              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan="5" className="am-table-message">
                      Loading appointments...
                    </td>
                  </tr>
                ) : (
                  filtered.map((appointment) => (
                    <tr key={appointment.id}>
                      <td className="am-patient">
                        <strong>{appointment.patient}</strong>
                        <small>Ref: #{appointment.id}</small>
                      </td>

                      <td>
                        {appointment.date}
                        <span className="am-at"> at </span>
                        {appointment.time}
                      </td>

                      <td>{appointment.doctor}</td>

                      <td>
                        <button
                          className={`am-status ${appointment.rawStatus}`}
                          type="button"
                          onClick={() => changeStatus(appointment)}
                          disabled={appointment.rawStatus === "cancelled"}
                          title="Click to change status"
                        >
                          {appointment.status}
                        </button>
                      </td>

                      <td className="am-row-actions">
                        <button
                          type="button"
                          onClick={() => editAppointment(appointment)}
                          title="Edit appointment"
                          disabled={appointment.rawStatus === "cancelled"}
                        >
                          <EditIcon />
                        </button>

                        <button
                          type="button"
                          onClick={() => cancelAppointment(appointment)}
                          title="Cancel appointment"
                          disabled={appointment.rawStatus === "cancelled"}
                        >
                          <TrashIcon />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {!loading && filtered.length === 0 && (
            <div className="am-no-results">
              No appointments match your filters.
            </div>
          )}
        </section>
      </main>

      {/* ADD / EDIT MODAL */}
      {showModal && (
        <div
          className="am-modal-overlay"
          onClick={() => !saving && setShowModal(false)}
        >
          <div
            className="am-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="am-modal-header">
              <div>
                <h2>
                  {editingAppointment
                    ? "Edit Appointment"
                    : "Add New Appointment"}
                </h2>
                <p>
                  Select a patient and an available dentist schedule.
                </p>
              </div>

              <button
                type="button"
                className="am-modal-close"
                onClick={() => setShowModal(false)}
                disabled={saving}
              >
                ×
              </button>
            </div>

            {error && (
              <div className="am-alert am-alert-error">{error}</div>
            )}

            <form onSubmit={saveAppointment}>
              <label>Patient</label>
              <select
                value={form.patient_id}
                onChange={(event) =>
                  handleFormChange("patient_id", event.target.value)
                }
                required
              >
                <option value="">Select patient</option>
                {patients.map((patient) => (
                  <option key={patient.id} value={patient.id}>
                    {patient.name}
                  </option>
                ))}
              </select>

              <label>Dentist Schedule</label>
              <select
                value={form.schedule_id}
                onChange={(event) =>
                  handleFormChange("schedule_id", event.target.value)
                }
                required
              >
                <option value="">Select dentist and schedule</option>

                {schedules
                  .filter(
                    (schedule) =>
                      schedule.available ||
                      String(schedule.id) === String(form.schedule_id)
                  )
                  .map((schedule) => (
                    <option key={schedule.id} value={schedule.id}>
                      {schedule.dentist} — {schedule.date} (
                      {formatTime(schedule.start_time)} -{" "}
                      {formatTime(schedule.end_time)})
                    </option>
                  ))}
              </select>

              {selectedSchedule && (
                <div className="am-selected-date">
                  Appointment date: <strong>{selectedSchedule.date}</strong>
                </div>
              )}

              <label>Available Time Slot</label>
              <select
                value={form.appointment_time}
                onChange={(event) =>
                  handleFormChange("appointment_time", event.target.value)
                }
                required
                disabled={!selectedSchedule}
              >
                <option value="">Select available time</option>

                {availableSlots.map((slot) => (
                  <option key={slot.value} value={slot.value}>
                    {slot.label}
                  </option>
                ))}

                {editingAppointment &&
                  form.appointment_time &&
                  !availableSlots.some(
                    (slot) => slot.value === form.appointment_time
                  ) && (
                    <option value={form.appointment_time}>
                      {formatTime(form.appointment_time)} (Current time)
                    </option>
                  )}
              </select>

              {selectedSchedule && availableSlots.length === 0 && (
                <p className="am-slot-note">
                  No available time slots for this schedule.
                </p>
              )}

              {editingAppointment && (
                <>
                  <label>Appointment Status</label>
                  <select
                    value={form.status}
                    onChange={(event) =>
                      handleFormChange("status", event.target.value)
                    }
                  >
                    <option value="pending">Pending</option>
                    <option value="approved">Approved</option>
                    <option value="completed">Completed</option>
                    <option value="cancelled">Cancelled</option>
                  </select>
                </>
              )}

              <div className="am-modal-actions">
                <button
                  type="button"
                  className="am-cancel-button"
                  onClick={() => setShowModal(false)}
                  disabled={saving}
                >
                  Close
                </button>

                <button
                  type="submit"
                  className="am-save-button"
                  disabled={saving}
                >
                  {saving
                    ? "Saving..."
                    : editingAppointment
                    ? "Save Changes"
                    : "Add Appointment"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default AppointmentManagement;
