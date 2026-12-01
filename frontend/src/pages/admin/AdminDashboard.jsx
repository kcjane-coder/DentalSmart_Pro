
import React, { useEffect, useState } from "react";

function AdminDashboard() {
  // DATABASE STATISTICS
  const [totalPatients, setTotalPatients] = useState(0);
  const [totalStaff, setTotalStaff] = useState(0);
  const [totalDentists, setTotalDentists] = useState(0);
  const [totalUsers, setTotalUsers] = useState(0);
  const [statsLoading, setStatsLoading] = useState(true);

  // FETCH ADMIN DASHBOARD STATISTICS
  useEffect(() => {
    const fetchDashboardStats = async () => {
      try {
        const token = sessionStorage.getItem("auth_token");

        if (!token) {
          throw new Error("Authentication token not found.");
        }

        const API_URL =
          import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

        const response = await fetch(
          `${API_URL}/api/admin/dashboard-stats`,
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
            data.message || "Failed to load dashboard statistics."
          );
        }

        setTotalPatients(Number(data.total_patients) || 0);
        setTotalStaff(Number(data.total_staff) || 0);
        setTotalDentists(Number(data.total_dentists) || 0);
        setTotalUsers(Number(data.total_users) || 0);
      } catch (error) {
        console.error("Dashboard statistics error:", error);
      } finally {
        setStatsLoading(false);
      }
    };

    fetchDashboardStats();
  }, []);

  // DASHBOARD STATISTICS
  const stats = [
    {
      label: "Total Active Patients",
      value: statsLoading ? "..." : totalPatients.toLocaleString(),
      icon: "fa-solid fa-users",
      color: "teal",
      note: "Registered patient accounts",
    },
    {
      label: "Total Staff",
      value: statsLoading ? "..." : totalStaff.toLocaleString(),
      icon: "fa-solid fa-user-tie",
      color: "orange",
      note: "Registered staff accounts",
    },
    {
      label: "Total Dentists",
      value: statsLoading ? "..." : totalDentists.toLocaleString(),
      icon: "fa-solid fa-tooth",
      color: "purple",
      note: "Registered dentist accounts",
    },
    {
      label: "Total Users",
      value: statsLoading ? "..." : totalUsers.toLocaleString(),
      icon: "fa-solid fa-users",
      color: "pink",
      note: "All registered accounts",
    },
  ];

  return (
    <div className="admin-dashboard">

      {/* WELCOME BANNER */}
      <div className="admin-welcome-banner">
        <div>
          <h2>Good day, Administrator!</h2>
          <p>Here's your dental clinic administration overview.</p>
        </div>

        <i className="fa-solid fa-tooth"></i>
      </div>

      {/* ANNOUNCEMENT */}
      <div className="admin-announcement">
        <i className="fa-solid fa-circle-check"></i>
        Welcome to the DentalSmart Administration Dashboard.
        Manage users, dentists, staff, and patient records efficiently.
      </div>

      {/* STATISTICS */}
      <section className="admin-stats-grid">
        {stats.map((stat) => (
          <div className="admin-stat-card" key={stat.label}>
            <div>
              <span className="admin-stat-label">
                {stat.label}
              </span>

              <h2>{stat.value}</h2>

              <p className={`admin-stat-note ${stat.color}`}>
                {stat.note}
              </p>
            </div>

            <div className={`admin-stat-icon ${stat.color}`}>
              <i className={stat.icon}></i>
            </div>
          </div>
        ))}
      </section>

      {/* DASHBOARD COLUMNS */}
      <div className="admin-dashboard-columns">

        {/* ADMIN ACTIONS - LEFT COLUMN */}
        <section className="admin-panel admin-schedule-panel">

          <div className="admin-panel-heading">
            <div>
              <h3>Admin Actions</h3>
              <p>System Management</p>
            </div>

            <a href="/admin/profile">View Profile</a>
          </div>

          {/* ADMIN QUICK ACTIONS */}
          <div className="admin-quick-actions">

            <a href="/admin/users">
              <i className="fa-solid fa-users"></i>
              Manage Users
            </a>

            <a href="/admin/dentists">
              <i className="fa-solid fa-tooth"></i>
              Manage Dentists
            </a>

            <a href="/admin/staff">
              <i className="fa-solid fa-user-tie"></i>
              Manage Staff
            </a>

            <a href="/admin/patients">
              <i className="fa-solid fa-user-group"></i>
              Manage Patients
            </a>

          </div>

        </section>

        {/* RIGHT COLUMN */}
        <div className="admin-right-column">

          {/* ADMINISTRATIVE INFORMATION */}
          <section className="admin-panel admin-activity-panel">

            <h3>Administrative Information</h3>

            <div className="admin-activity-item">
              <span className="activity-dot green"></span>

              <div>
                <strong>User Account Management</strong>
                <small>
                  Manage registered system users and account roles.
                </small>
              </div>
            </div>

            <div className="admin-activity-item">
              <span className="activity-dot blue"></span>

              <div>
                <strong>Dentist Account Management</strong>
                <small>
                  Maintain dentist account information and records.
                </small>
              </div>
            </div>

            <div className="admin-activity-item">
              <span className="activity-dot orange"></span>

              <div>
                <strong>Staff Account Management</strong>
                <small>
                  Maintain staff accounts and system access.
                </small>
              </div>
            </div>

          </section>

        </div>
      </div>

    </div>
  );
}

export default AdminDashboard;
