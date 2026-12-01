
import React, { useEffect, useState } from "react";

const API_URL = "http://127.0.0.1:8000/api";

function getToday() {
  const today = new Date();
  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, "0");
  const day = String(today.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function getArray(response) {
  if (Array.isArray(response)) return response;
  if (Array.isArray(response?.data)) return response.data;
  if (Array.isArray(response?.data?.data)) return response.data.data;
  if (Array.isArray(response?.patients)) return response.patients;
  if (Array.isArray(response?.appointments)) return response.appointments;
  if (Array.isArray(response?.posts)) return response.posts;
  return [];
}

function getPatientName(appointment) {
  const patient = appointment?.patient || {};
  const user = patient.user || {};

  const firstName =
    patient.first_name ||
    user.first_name ||
    appointment?.patient_first_name ||
    appointment?.first_name ||
    "";

  const lastName =
    patient.last_name ||
    user.last_name ||
    appointment?.patient_last_name ||
    appointment?.last_name ||
    "";

  return (
    `${firstName} ${lastName}`.trim() ||
    patient.name ||
    user.name ||
    appointment?.patient_name ||
    "Unknown Patient"
  );
}

function getUserName(patient) {
  const user = patient?.user || {};

  const firstName = patient?.first_name || user.first_name || "";
  const lastName = patient?.last_name || user.last_name || "";

  return (
    `${firstName} ${lastName}`.trim() ||
    patient?.name ||
    user.name ||
    "Unknown Patient"
  );
}

function formatTime(time) {
  if (!time) return "Time not specified";

  const parts = String(time).split(":");
  if (parts.length < 2) return time;

  let hours = Number(parts[0]);
  const minutes = parts[1].substring(0, 2);
  const period = hours >= 12 ? "PM" : "AM";

  hours = hours % 12 || 12;

  return `${String(hours).padStart(2, "0")}:${minutes} ${period}`;
}

function formatDate(date) {
  if (!date) return "Date not specified";

  const parsedDate = new Date(
    `${String(date).substring(0, 10)}T00:00:00`
  );

  if (Number.isNaN(parsedDate.getTime())) return date;

  return parsedDate.toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

function getAppointmentStatus(status, time) {
  const normalizedStatus = String(status || "pending").toLowerCase();

  switch (normalizedStatus) {
    case "completed":
      return {
        label: "Completed",
        className: "completed",
      };

    case "in_progress":
      return {
        label: "In Progress",
        className: "in-progress",
      };

    case "approved":
      return {
        label: `Scheduled • ${formatTime(time)}`,
        className: "confirmed",
      };

    case "pending":
      return {
        label: "Awaiting Confirmation",
        className: "pending",
      };

    case "cancelled":
      return {
        label: "Cancelled",
        className: "cancelled",
      };

    default:
      return {
        label: status || "Pending",
        className: normalizedStatus,
      };
  }
}

function StaffDashboard() {
  const [statistics, setStatistics] = useState({
    totalPatients: 0,
    todayAppointments: 0,
    pendingAppointments: 0,
    publishedPosts: 0,
  });

  const [patients, setPatients] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [pendingAppointments, setPendingAppointments] = useState([]);
  const [publishedPosts, setPublishedPosts] = useState([]);

  const [activeCard, setActiveCard] = useState("today");
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  // CUSTOM CONFIRMATION MODAL
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [selectedAppointment, setSelectedAppointment] = useState(null);
  const [selectedAction, setSelectedAction] = useState("");

  const today = getToday();

  const formattedDate = new Date().toLocaleDateString("en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  // INITIAL LOAD
  useEffect(() => {
    fetchDashboardData();
  }, []);

  // SUCCESS MESSAGE DISAPPEARS AFTER 2 SECONDS
  useEffect(() => {
    if (!successMessage) return;

    const timer = setTimeout(() => {
      setSuccessMessage("");
    }, 2000);

    return () => clearTimeout(timer);
  }, [successMessage]);

  const getHeaders = () => {
    const token = sessionStorage.getItem("auth_token");

    return {
      Accept: "application/json",
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    };
  };

  // FETCH DASHBOARD DATA
  const fetchDashboardData = async () => {
    try {
      setLoading(true);
      setErrorMessage("");

      const headers = getHeaders();

      const [
        patientsResponse,
        appointmentsResponse,
        postsResponse,
      ] = await Promise.all([
        fetch(`${API_URL}/staff/patients`, { headers }),
        fetch(`${API_URL}/staff/appointments`, { headers }),
        fetch(`${API_URL}/staff/posts`, { headers }),
      ]);

      const responses = [
        patientsResponse,
        appointmentsResponse,
        postsResponse,
      ];

      if (responses.some((response) => response.status === 401)) {
        throw new Error("Your session has expired. Please login again.");
      }

      if (responses.some((response) => !response.ok)) {
        throw new Error("Unable to load dashboard information.");
      }

      const [
        patientsData,
        appointmentsData,
        postsData,
      ] = await Promise.all(
        responses.map((response) => response.json())
      );

      const patientsList = getArray(patientsData);
      const allAppointments = getArray(appointmentsData);
      const posts = getArray(postsData);

      // TODAY'S APPOINTMENTS
      const todayList = allAppointments
        .filter((appointment) => {
          const appointmentDate = String(
            appointment.appointment_date || ""
          ).substring(0, 10);

          return (
            appointmentDate === today &&
            appointment.status?.toLowerCase() !== "cancelled"
          );
        })
        .sort((a, b) =>
          String(a.appointment_time || "").localeCompare(
            String(b.appointment_time || "")
          )
        );

      // PENDING APPOINTMENTS
      const pendingList = allAppointments
        .filter(
          (appointment) =>
            appointment.status?.toLowerCase() === "pending"
        )
        .sort((a, b) => {
          const dateCompare = String(
            a.appointment_date || ""
          ).localeCompare(String(b.appointment_date || ""));

          if (dateCompare !== 0) return dateCompare;

          return String(a.appointment_time || "").localeCompare(
            String(b.appointment_time || "")
          );
        });

      // PUBLISHED POSTS
      const publishedList = posts.filter((post) => {
        const isPublished =
          post.is_published === true ||
          post.is_published === 1 ||
          post.is_published === "1";

        return isPublished && !post.archive_at;
      });

      setPatients(patientsList);
      setAppointments(todayList);
      setPendingAppointments(pendingList);
      setPublishedPosts(publishedList);

      setStatistics({
        totalPatients: patientsList.length,
        todayAppointments: todayList.length,
        pendingAppointments: pendingList.length,
        publishedPosts: publishedList.length,
      });
    } catch (error) {
      console.error("Staff Dashboard Error:", error);
      setErrorMessage(error.message || "Something went wrong.");
    } finally {
      setLoading(false);
    }
  };

  // OPEN CONFIRMATION MODAL
  const openConfirmationModal = (appointment, action) => {
    setSelectedAppointment(appointment);
    setSelectedAction(action);
    setErrorMessage("");
    setSuccessMessage("");
    setShowConfirmModal(true);
  };

  // CLOSE CONFIRMATION MODAL
  const closeConfirmationModal = () => {
    if (updatingId !== null) return;

    setShowConfirmModal(false);
    setSelectedAppointment(null);
    setSelectedAction("");
  };

  // STAFF ONLY: CONFIRM OR CANCEL APPOINTMENT
  const updateAppointmentStatus = async () => {
    if (!selectedAppointment || !selectedAction) return;

    const appointmentId =
      selectedAppointment.appointment_id ||
      selectedAppointment.id;

    if (!appointmentId) {
      setErrorMessage("Appointment ID is missing.");
      return;
    }

    const patientName = getPatientName(selectedAppointment);
    const action = selectedAction;

    const newStatus =
      action === "confirm" ? "approved" : "cancelled";

    try {
      setUpdatingId(appointmentId);
      setErrorMessage("");

      const response = await fetch(
        `${API_URL}/staff/appointments/${appointmentId}`,
        {
          method: "PATCH",
          headers: getHeaders(),
          body: JSON.stringify({
            status: newStatus,
          }),
        }
      );

      const result = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          result.message || "Unable to update appointment status."
        );
      }

      setShowConfirmModal(false);
      setSelectedAppointment(null);
      setSelectedAction("");

      setSuccessMessage(
        action === "confirm"
          ? `Appointment for ${patientName} has been successfully confirmed.`
          : `Appointment for ${patientName} has been successfully cancelled.`
      );

      await fetchDashboardData();
    } catch (error) {
      console.error("Appointment Status Error:", error);
      setErrorMessage(error.message || "Unable to update appointment.");
    } finally {
      setUpdatingId(null);
    }
  };

  // DASHBOARD CARDS
  const stats = [
    {
      id: "patients",
      label: "Total Patients",
      value: statistics.totalPatients,
      icon: "fa-solid fa-users",
      color: "teal",
      note: "Registered patients",
    },
    {
      id: "today",
      label: "Today's Appointments",
      value: statistics.todayAppointments,
      icon: "fa-solid fa-calendar-check",
      color: "orange",
      note: "Scheduled for today",
    },
    {
      id: "pending",
      label: "Pending Appointments",
      value: statistics.pendingAppointments,
      icon: "fa-solid fa-clock",
      color: "purple",
      note: "Awaiting staff confirmation",
    },
    {
      id: "posts",
      label: "Published Posts",
      value: statistics.publishedPosts,
      icon: "fa-solid fa-newspaper",
      color: "pink",
      note: "Active clinic posts",
    },
  ];

  // SELECTED CARD CONTENT
  const getSelectedData = () => {
    switch (activeCard) {
      case "patients":
        return {
          title: "Registered Patients",
          subtitle: `${patients.length} registered patient(s)`,
          data: patients,
          type: "patients",
        };

      case "today":
        return {
          title: "Today's Appointments",
          subtitle: formattedDate,
          data: appointments,
          type: "appointments",
        };

      case "pending":
        return {
          title: "Pending Appointments",
          subtitle: `${pendingAppointments.length} appointment(s) awaiting staff confirmation`,
          data: pendingAppointments,
          type: "pending",
        };

      case "posts":
        return {
          title: "Published Clinic Posts",
          subtitle: `${publishedPosts.length} active published post(s)`,
          data: publishedPosts,
          type: "posts",
        };

      default:
        return {
          title: "Today's Appointments",
          subtitle: formattedDate,
          data: appointments,
          type: "appointments",
        };
    }
  };

  const selected = getSelectedData();
  const isConfirmAction = selectedAction === "confirm";

  return (
    <div className="staff-dashboard">

      {/* PAGE HEADER */}
      <div className="staff-dashboard-header">
        <div>
          <h2>Staff Dashboard</h2>
          <p>Overview of your dental clinic operations.</p>
        </div>

        <div className="staff-dashboard-date">
          <i className="fa-regular fa-calendar"></i>
          {formattedDate}
        </div>
      </div>

      {/* SMALLER STATISTICS CARDS */}
      <section
        className="staff-stats-grid"
        style={{ gap: "14px" }}
      >
        {stats.map((stat) => (
          <button
            type="button"
            className={`staff-stat-card ${
              activeCard === stat.id ? "active" : ""
            }`}
            key={stat.id}
            onClick={() => {
              setActiveCard(stat.id);
              setSuccessMessage("");
              setErrorMessage("");
            }}
            aria-pressed={activeCard === stat.id}
            style={{
              minHeight: "118px",
              padding: "15px 17px",
              borderRadius: "12px",
            }}
          >
            <div>
              <span
                className="staff-stat-label"
                style={{ fontSize: "13px" }}
              >
                {stat.label}
              </span>

              <h2
                style={{
                  fontSize: "25px",
                  margin: "7px 0 4px",
                }}
              >
                {loading ? "..." : stat.value.toLocaleString()}
              </h2>

              <p
                className={`staff-stat-note ${stat.color}`}
                style={{ fontSize: "11px" }}
              >
                {stat.note}
              </p>
            </div>

            <div
              className={`staff-stat-icon ${stat.color}`}
              style={{
                width: "42px",
                height: "42px",
                fontSize: "17px",
                flexShrink: 0,
              }}
            >
              <i className={stat.icon}></i>
            </div>
          </button>
        ))}
      </section>

      {/* SELECTED CARD DETAILS */}
      <section className="staff-panel staff-schedule-panel">

        <div className="staff-panel-heading">
          <div>
            <h3>{selected.title}</h3>
            <p>{selected.subtitle}</p>
          </div>

          <button
            type="button"
            className="staff-refresh-button"
            onClick={fetchDashboardData}
            disabled={loading}
          >
            <i
              className={`fa-solid fa-rotate ${
                loading ? "fa-spin" : ""
              }`}
            ></i>
            Refresh
          </button>
        </div>

        {errorMessage && (
          <div className="staff-dashboard-message error">
            <i className="fa-solid fa-circle-exclamation"></i>
            {errorMessage}
          </div>
        )}

        {successMessage && (
          <div className="staff-dashboard-message success">
            <i className="fa-solid fa-circle-check"></i>
            {successMessage}
          </div>
        )}

        {loading ? (
          <div className="staff-dashboard-message">
            <i className="fa-solid fa-spinner fa-spin"></i>
            Loading dashboard information...
          </div>
        ) : selected.data.length === 0 ? (
          <div className="staff-dashboard-empty">
            <i className="fa-regular fa-folder-open"></i>
            <h4>No Records Found</h4>
            <p>There are no records available in this section.</p>
          </div>
        ) : selected.type === "patients" ? (

          /* REGISTERED PATIENTS */
          <div className="staff-appointment-list">
            {selected.data.map((patient, index) => (
              <div
                className="staff-appointment-row"
                key={patient.patient_id || patient.id || index}
              >
                <div className="staff-appointment-time">
                  <i className="fa-solid fa-user"></i>
                </div>

                <div className="staff-appointment-details">
                  <strong>{getUserName(patient)}</strong>
                  <span>
                    {patient.email ||
                      patient.user?.email ||
                      "No email available"}
                  </span>
                </div>

                <span className="staff-appointment-status confirmed">
                  Patient
                </span>
              </div>
            ))}
          </div>

        ) : selected.type === "pending" ? (

          /* PENDING APPOINTMENTS WITH STAFF ACTIONS */
          <div className="staff-appointment-list">
            {selected.data.map((appointment, index) => {
              const appointmentId =
                appointment.appointment_id || appointment.id;

              return (
                <div
                  className="staff-appointment-row staff-pending-row"
                  key={appointmentId || index}
                >
                  <div className="staff-appointment-time">
                    {formatTime(appointment.appointment_time)}
                  </div>

                  <div className="staff-appointment-details">
                    <strong>{getPatientName(appointment)}</strong>

                    <span>
                      Appointment #{appointmentId}
                      {" • "}
                      {formatDate(appointment.appointment_date)}
                    </span>

                    <span className="staff-pending-label">
                      Waiting for staff confirmation
                    </span>
                  </div>

                  <div className="staff-pending-actions">
                    <button
                      type="button"
                      className="staff-confirm-button"
                      onClick={() =>
                        openConfirmationModal(appointment, "confirm")
                      }
                      disabled={updatingId === appointmentId}
                    >
                      <i className="fa-solid fa-check"></i>
                      Confirm
                    </button>

                    <button
                      type="button"
                      className="staff-cancel-button"
                      onClick={() =>
                        openConfirmationModal(appointment, "cancel")
                      }
                      disabled={updatingId === appointmentId}
                    >
                      <i className="fa-solid fa-xmark"></i>
                      Cancel
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

        ) : selected.type === "appointments" ? (

          /* TODAY'S APPOINTMENTS */
          <div className="staff-appointment-list">
            {selected.data.map((appointment, index) => {
              const statusInfo = getAppointmentStatus(
                appointment.status,
                appointment.appointment_time
              );

              return (
                <div
                  className="staff-appointment-row"
                  key={
                    appointment.appointment_id ||
                    appointment.id ||
                    index
                  }
                >
                  <div className="staff-appointment-time">
                    {formatTime(appointment.appointment_time)}
                  </div>

                  <div className="staff-appointment-details">
                    <strong>{getPatientName(appointment)}</strong>

                    <span>
                      Appointment #
                      {appointment.appointment_id || appointment.id}
                      {" • "}
                      {formatDate(appointment.appointment_date)}
                    </span>
                  </div>

                  <span
                    className={`staff-appointment-status ${statusInfo.className}`}
                  >
                    {statusInfo.label}
                  </span>
                </div>
              );
            })}
          </div>

        ) : (

          /* PUBLISHED POSTS */
          <div className="staff-appointment-list">
            {selected.data.map((post, index) => (
              <div
                className="staff-appointment-row"
                key={post.post_id || post.id || index}
              >
                <div className="staff-appointment-time">
                  <i className="fa-solid fa-newspaper"></i>
                </div>

                <div className="staff-appointment-details">
                  <strong>
                    {post.caption || post.title || "Clinic Post"}
                  </strong>

                  <span>Post #{post.post_id || post.id}</span>
                </div>

                <span className="staff-appointment-status confirmed">
                  Published
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* CUSTOM CONFIRMATION MODAL */}
      {showConfirmModal && selectedAppointment && (
        <div
          className="staff-confirm-modal-overlay"
          onClick={closeConfirmationModal}
        >
          <div
            className="staff-confirm-modal"
            onClick={(event) => event.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="staff-confirm-title"
          >
            <div
              className={`staff-confirm-modal-icon ${
                isConfirmAction ? "approve" : "cancel"
              }`}
            >
              <i
                className={`fa-solid ${
                  isConfirmAction
                    ? "fa-calendar-check"
                    : "fa-calendar-xmark"
                }`}
              ></i>
            </div>

            <h3 id="staff-confirm-title">
              {isConfirmAction
                ? "Confirm Appointment?"
                : "Cancel Appointment?"}
            </h3>

            <p className="staff-confirm-description">
              {isConfirmAction
                ? "Please review the appointment details before confirming this booking."
                : "Are you sure you want to cancel this appointment? Please review the details before proceeding."}
            </p>

            <div className="staff-confirm-appointment-info">
              <div className="staff-confirm-info-row">
                <span>Patient Name</span>
                <strong>
                  {getPatientName(selectedAppointment)}
                </strong>
              </div>

              <div className="staff-confirm-info-row">
                <span>Appointment ID</span>
                <strong>
                  #
                  {selectedAppointment.appointment_id ||
                    selectedAppointment.id}
                </strong>
              </div>

              <div className="staff-confirm-info-row">
                <span>Appointment Date</span>
                <strong>
                  {formatDate(selectedAppointment.appointment_date)}
                </strong>
              </div>

              <div className="staff-confirm-info-row">
                <span>Appointment Time</span>
                <strong>
                  {formatTime(selectedAppointment.appointment_time)}
                </strong>
              </div>
            </div>

            <div
              className={`staff-confirm-warning ${
                isConfirmAction ? "approve" : "cancel"
              }`}
            >
              <i
                className={`fa-solid ${
                  isConfirmAction
                    ? "fa-circle-info"
                    : "fa-triangle-exclamation"
                }`}
              ></i>

              <p>
                {isConfirmAction
                  ? "By confirming, this appointment will be approved and the patient can proceed with the scheduled visit."
                  : "Cancelling this appointment will change its status to Cancelled. The appointment slot may become available again."}
              </p>
            </div>

            <div className="staff-confirm-modal-actions">
              <button
                type="button"
                className="staff-modal-back-button"
                onClick={closeConfirmationModal}
                disabled={updatingId !== null}
              >
                Go Back
              </button>

              <button
                type="button"
                className={`staff-modal-action-button ${
                  isConfirmAction ? "approve" : "cancel"
                }`}
                onClick={updateAppointmentStatus}
                disabled={updatingId !== null}
              >
                {updatingId !== null ? (
                  <>
                    <i className="fa-solid fa-spinner fa-spin"></i>
                    Processing...
                  </>
                ) : (
                  <>
                    <i
                      className={`fa-solid ${
                        isConfirmAction ? "fa-check" : "fa-xmark"
                      }`}
                    ></i>

                    {isConfirmAction
                      ? "Yes, Confirm Appointment"
                      : "Yes, Cancel Appointment"}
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

export default StaffDashboard;
