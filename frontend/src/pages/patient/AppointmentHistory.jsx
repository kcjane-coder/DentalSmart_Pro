
import { useEffect, useState } from "react";
import "../../App.css";

const API_URL = "http://127.0.0.1:8000/api";

function AppointmentHistory() {
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [filterStatus, setFilterStatus] = useState("All");
  const [selectedAppointment, setSelectedAppointment] = useState(null);
  const [cancelling, setCancelling] = useState(false);

  // =====================================
  // FETCH PATIENT APPOINTMENTS
  // =====================================

  const fetchAppointments = async () => {
    const token = sessionStorage.getItem("auth_token");

    if (!token) {
      setErrorMessage("Please log in to view your appointments.");
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setErrorMessage("");

      const response = await fetch(
        `${API_URL}/patient/appointments`,
        {
          method: "GET",
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message || "Unable to retrieve appointments."
        );
      }

      setAppointments(data.appointments || []);
    } catch (error) {
      console.error("Appointment history error:", error);
      setErrorMessage(error.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAppointments();
  }, []);

  // =====================================
  // SUCCESS MESSAGE AUTO HIDE
  // =====================================

  useEffect(() => {
    if (!successMessage) return;

    const timer = setTimeout(() => {
      setSuccessMessage("");
    }, 3000);

    return () => clearTimeout(timer);
  }, [successMessage]);

  // =====================================
  // FORMAT DATE
  // =====================================

  const formatDate = (date) => {
    if (!date) return "N/A";

    const parsedDate = new Date(
      `${String(date).substring(0, 10)}T00:00:00`
    );

    if (Number.isNaN(parsedDate.getTime())) return "N/A";

    return parsedDate.toLocaleDateString("en-US", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  };

  // =====================================
  // FORMAT TIME
  // =====================================

  const formatTime = (time) => {
    if (!time) return "N/A";

    const [hours, minutes] = String(time).split(":");

    const date = new Date();
    date.setHours(Number(hours), Number(minutes), 0);

    return date.toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  // =====================================
  // GET APPOINTMENT DATE AND TIME
  // =====================================

  const getAppointmentDateTime = (appointment) => {
    const date = String(
      appointment.appointment_date || ""
    ).substring(0, 10);

    const time = String(
      appointment.appointment_time || ""
    );

    if (!date || !time) return null;

    const appointmentDateTime = new Date(
      `${date}T${time}`
    );

    if (Number.isNaN(appointmentDateTime.getTime())) {
      return null;
    }

    return appointmentDateTime;
  };

  // =====================================
  // CHECK 24-HOUR CANCELLATION RULE
  // =====================================

  const canPatientCancel = (appointment) => {
    const status = String(
      appointment.status || ""
    ).toLowerCase();

    // Only pending and approved appointments
    // can be cancelled by patients.
    if (!["pending", "approved"].includes(status)) {
      return false;
    }

    const appointmentDateTime =
      getAppointmentDateTime(appointment);

    if (!appointmentDateTime) return false;

    const now = new Date();

    const remainingTime =
      appointmentDateTime.getTime() - now.getTime();

    const twentyFourHours = 24 * 60 * 60 * 1000;

    return remainingTime >= twentyFourHours;
  };

  // =====================================
  // GET CANCELLATION MESSAGE
  // =====================================

  const getCancellationMessage = (appointment) => {
    const appointmentDateTime =
      getAppointmentDateTime(appointment);

    if (!appointmentDateTime) {
      return "Unable to determine the appointment schedule.";
    }

    const now = new Date();

    if (appointmentDateTime <= now) {
      return "This appointment has already started or passed.";
    }

    if (
      String(appointment.status).toLowerCase() === "cancelled"
    ) {
      return "This appointment has already been cancelled.";
    }

    if (
      !["pending", "approved"].includes(
        String(appointment.status).toLowerCase()
      )
    ) {
      return "This appointment can no longer be cancelled.";
    }

    return "Patient cancellation is only allowed at least 24 hours before the scheduled appointment.";
  };

  // =====================================
  // CANCEL PATIENT APPOINTMENT
  // =====================================

  const cancelAppointment = async () => {
    if (!selectedAppointment) return;

    if (!canPatientCancel(selectedAppointment)) {
      setErrorMessage(
        getCancellationMessage(selectedAppointment)
      );
      return;
    }

    const appointmentId =
      selectedAppointment.appointment_id;

    if (!appointmentId) {
      setErrorMessage("Appointment ID is missing.");
      return;
    }

    const confirmed = window.confirm(
      "Are you sure you want to cancel this appointment?"
    );

    if (!confirmed) return;

    const token = sessionStorage.getItem("auth_token");

    try {
      setCancelling(true);
      setErrorMessage("");
      setSuccessMessage("");

      const response = await fetch(
        `${API_URL}/patient/appointments/${appointmentId}`,
        {
          method: "PATCH",
          headers: {
            Accept: "application/json",
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            status: "cancelled",
          }),
        }
      );

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          data.message || "Unable to cancel appointment."
        );
      }

      setSelectedAppointment(null);

      setSuccessMessage(
        "Your appointment has been successfully cancelled."
      );

      await fetchAppointments();
    } catch (error) {
      console.error("Cancel Appointment Error:", error);
      setErrorMessage(error.message);
    } finally {
      setCancelling(false);
    }
  };

  // =====================================
  // STATUS HELPERS
  // =====================================

  const getStatus = (appointment) => {
    const status = appointment.status?.toLowerCase();

    if (status === "completed") return "Completed";
    if (status === "cancelled") return "Cancelled";
    if (status === "in_progress") return "In Progress";

    if (
      status === "pending" ||
      status === "approved"
    ) {
      const appointmentDate = appointment.appointment_date;

      const today = new Date();
      today.setHours(0, 0, 0, 0);

      const date = new Date(
        appointmentDate + "T00:00:00"
      );

      if (date >= today) {
        return "Upcoming";
      }

      return status === "approved" ? "Approved" : "Pending";
    }

    return status
      ? status.charAt(0).toUpperCase() + status.slice(1)
      : "Unknown";
  };

  // =====================================
  // APPOINTMENT STATISTICS
  // =====================================

  const totalAppointments = appointments.length;

  const completedAppointments = appointments.filter(
    (appointment) =>
      getStatus(appointment) === "Completed"
  ).length;

  const upcomingAppointments = appointments.filter(
    (appointment) =>
      getStatus(appointment) === "Upcoming"
  ).length;

  const cancelledAppointments = appointments.filter(
    (appointment) =>
      getStatus(appointment) === "Cancelled"
  ).length;

  // =====================================
  // SEARCH AND FILTER
  // =====================================

  const filteredAppointments = appointments.filter(
    (appointment) => {
      const dentistName = [
        appointment.dentist_first_name,
        appointment.dentist_last_name,
      ]
        .filter(Boolean)
        .join(" ");

      const serviceName =
        appointment.service_name ||
        appointment.service ||
        appointment.treatment ||
        "";

      const matchesSearch =
        dentistName
          .toLowerCase()
          .includes(searchTerm.toLowerCase()) ||
        serviceName
          .toLowerCase()
          .includes(searchTerm.toLowerCase()) ||
        appointment.status
          ?.toLowerCase()
          .includes(searchTerm.toLowerCase());

      const matchesStatus =
        filterStatus === "All" ||
        getStatus(appointment) === filterStatus;

      return matchesSearch && matchesStatus;
    }
  );

  // =====================================
  // RENDER
  // =====================================

  return (
    <div className="appointment-history-page">

      {/* PAGE HEADER */}

      <div className="history-header">
        <div>
          <h1>Appointments</h1>
          <p>
            Track and manage all your dental appointments.
          </p>
        </div>
      </div>

      {/* SUCCESS MESSAGE */}

      {successMessage && (
        <div className="staff-dashboard-message success">
          <i className="fa-solid fa-circle-check"></i>
          {successMessage}
        </div>
      )}

      {/* ERROR MESSAGE */}

      {errorMessage && !loading && (
        <div className="staff-dashboard-message error">
          <i className="fa-solid fa-circle-exclamation"></i>
          {errorMessage}

          <button
            type="button"
            onClick={() => setErrorMessage("")}
            style={{
              marginLeft: "auto",
              border: "none",
              background: "transparent",
              cursor: "pointer",
            }}
          >
            <i className="fa-solid fa-xmark"></i>
          </button>
        </div>
      )}

      {/* SUMMARY CARDS */}

      <div className="history-stats">

        <div className="history-stat-card">
          <div className="history-stat-icon blue">
            <i className="fa-solid fa-calendar-days"></i>
          </div>

          <div>
            <p>Total Appointments</p>
            <h2>{loading ? "..." : totalAppointments}</h2>
          </div>
        </div>

        <div className="history-stat-card">
          <div className="history-stat-icon green">
            <i className="fa-solid fa-check"></i>
          </div>

          <div>
            <p>Completed</p>
            <h2>{loading ? "..." : completedAppointments}</h2>
          </div>
        </div>

        <div className="history-stat-card">
          <div className="history-stat-icon orange">
            <i className="fa-regular fa-clock"></i>
          </div>

          <div>
            <p>Upcoming</p>
            <h2>{loading ? "..." : upcomingAppointments}</h2>
          </div>
        </div>

        <div className="history-stat-card">
          <div className="history-stat-icon red">
            <i className="fa-solid fa-xmark"></i>
          </div>

          <div>
            <p>Cancelled</p>
            <h2>{loading ? "..." : cancelledAppointments}</h2>
          </div>
        </div>

      </div>

      {/* APPOINTMENT CONTENT */}

      <div className="history-content">

        <div className="history-toolbar">
          <div>
            <h2>My Appointments</h2>
            <p>
              View your previous and upcoming appointments.
            </p>
          </div>

          <input
            type="text"
            className="history-search"
            placeholder="Search dentist or service..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>

        {/* FILTER BUTTONS */}

        <div className="history-filters">
          {["All", "Upcoming", "Completed", "Cancelled"].map(
            (status) => (
              <button
                key={status}
                type="button"
                className={`history-filter-btn ${
                  filterStatus === status ? "active" : ""
                }`}
                onClick={() => setFilterStatus(status)}
              >
                {status}
              </button>
            )
          )}
        </div>

        {/* LOADING */}

        {loading && (
          <div className="history-empty">
            <i className="fa-solid fa-spinner fa-spin"></i>
            <p>Loading your appointments...</p>
          </div>
        )}

        {/* ERROR */}

        {!loading && errorMessage && (
          <div className="history-empty">
            <i className="fa-solid fa-circle-exclamation"></i>
            <p>{errorMessage}</p>

            <button
              type="button"
              className="history-view-btn"
              onClick={fetchAppointments}
            >
              Try Again
            </button>
          </div>
        )}

        {/* APPOINTMENT TABLE */}

        {!loading && !errorMessage && (
          <div className="history-table-wrapper">

            <table className="history-table">

              <thead>
                <tr>
                  <th>Dentist</th>
                  <th>Service</th>
                  <th>Appointment Date</th>
                  <th>Time</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>

              <tbody>
                {filteredAppointments.length > 0 ? (
                  filteredAppointments.map((appointment) => {
                    const dentistName = [
                      appointment.dentist_first_name,
                      appointment.dentist_last_name,
                    ]
                      .filter(Boolean)
                      .join(" ") || "Dentist";

                    const serviceName =
                      appointment.service_name ||
                      appointment.service ||
                      appointment.treatment ||
                      "Not specified";

                    const status = getStatus(appointment);

                    return (
                      <tr key={appointment.appointment_id}>

                        <td>
                          <strong>{dentistName}</strong>
                        </td>

                        <td>{serviceName}</td>

                        <td>
                          {formatDate(appointment.appointment_date)}
                        </td>

                        <td>
                          {formatTime(appointment.appointment_time)}
                        </td>

                        <td>
                          <span
                            className={`history-status ${status
                              .toLowerCase()
                              .replace(/\s+/g, "-")}`}
                          >
                            {status}
                          </span>
                        </td>

                        <td>
                          <button
                            type="button"
                            className="history-view-btn"
                            onClick={() =>
                              setSelectedAppointment(appointment)
                            }
                          >
                            View Details
                          </button>
                        </td>

                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan="6" className="history-empty">
                      <i className="fa-regular fa-calendar-xmark"></i>
                      <p>No appointment records found.</p>
                    </td>
                  </tr>
                )}
              </tbody>

            </table>

          </div>
        )}

      </div>

      {/* APPOINTMENT DETAILS MODAL */}

      {selectedAppointment && (
        <div
          className="history-modal-overlay"
          onClick={() => setSelectedAppointment(null)}
        >
          <div
            className="history-modal"
            onClick={(e) => e.stopPropagation()}
          >

            <div className="history-modal-header">
              <h2>Appointment Details</h2>

              <button
                type="button"
                onClick={() => setSelectedAppointment(null)}
              >
                <i className="fa-solid fa-xmark"></i>
              </button>
            </div>

            <div className="history-detail-list">

              <p>
                <strong>Appointment ID:</strong>{" "}
                #{selectedAppointment.appointment_id}
              </p>

              <p>
                <strong>Dentist:</strong>{" "}
                {[
                  selectedAppointment.dentist_first_name,
                  selectedAppointment.dentist_last_name,
                ].filter(Boolean).join(" ") || "Dentist"}
              </p>

              <p>
                <strong>Service:</strong>{" "}
                {selectedAppointment.service_name ||
                  selectedAppointment.service ||
                  selectedAppointment.treatment ||
                  "Not specified"}
              </p>

              <p>
                <strong>Appointment Date:</strong>{" "}
                {formatDate(selectedAppointment.appointment_date)}
              </p>

              <p>
                <strong>Appointment Time:</strong>{" "}
                {formatTime(selectedAppointment.appointment_time)}
              </p>

              <p>
                <strong>Booking Date:</strong>{" "}
                {selectedAppointment.created_at
                  ? formatDate(
                      selectedAppointment.created_at.substring(0, 10)
                    )
                  : "N/A"}
              </p>

              <p>
                <strong>Status:</strong>{" "}
                {getStatus(selectedAppointment)}
              </p>

            </div>

            {/* PATIENT CANCELLATION RULE */}

            {canPatientCancel(selectedAppointment) ? (
              <div
                style={{
                  background: "#fff7ed",
                  color: "#9a3412",
                  padding: "12px",
                  borderRadius: "8px",
                  fontSize: "13px",
                  marginTop: "15px",
                }}
              >
                <i className="fa-solid fa-circle-info"></i>{" "}
                You can cancel this appointment because it is at least
                24 hours before your scheduled visit.
              </div>
            ) : (
              ["pending", "approved"].includes(
                String(selectedAppointment.status).toLowerCase()
              ) && (
                <div
                  style={{
                    background: "#fff1f2",
                    color: "#be123c",
                    padding: "12px",
                    borderRadius: "8px",
                    fontSize: "13px",
                    marginTop: "15px",
                  }}
                >
                  <i className="fa-solid fa-circle-exclamation"></i>{" "}
                  {getCancellationMessage(selectedAppointment)}
                </div>
              )
            )}

            <div
              style={{
                display: "flex",
                justifyContent: "flex-end",
                gap: "10px",
                marginTop: "20px",
                flexWrap: "wrap",
              }}
            >
              {/* CANCEL APPOINTMENT BUTTON */}

              {canPatientCancel(selectedAppointment) && (
                <button
                  type="button"
                  onClick={cancelAppointment}
                  disabled={cancelling}
                  style={{
                    background: "#dc2626",
                    color: "#ffffff",
                    border: "none",
                    borderRadius: "8px",
                    padding: "10px 16px",
                    cursor: cancelling ? "not-allowed" : "pointer",
                    opacity: cancelling ? 0.7 : 1,
                  }}
                >
                  {cancelling ? (
                    <>
                      <i className="fa-solid fa-spinner fa-spin"></i>
                      {" "}Cancelling...
                    </>
                  ) : (
                    <>
                      <i className="fa-solid fa-xmark"></i>
                      {" "}Cancel Appointment
                    </>
                  )}
                </button>
              )}

              <button
                type="button"
                className="history-close-btn"
                onClick={() => setSelectedAppointment(null)}
                disabled={cancelling}
              >
                Close
              </button>
            </div>

          </div>
        </div>
      )}

    </div>
  );
}

export default AppointmentHistory;
