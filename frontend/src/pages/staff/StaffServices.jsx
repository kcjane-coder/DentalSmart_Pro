
import React, { useEffect, useState } from "react";
import "../../App.css";

const API = "http://127.0.0.1:8000/api";

const emptyForm = {
  service_name: "",
  description: "",
  price: "",
  duration_minutes: 30,
  status: "active",
};

function StaffServices() {
  const [services, setServices] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const token = sessionStorage.getItem("auth_token");

  const headers = {
    Accept: "application/json",
    Authorization: `Bearer ${token}`,
  };

  const fetchServices = async () => {
    try {
      setLoading(true);
      setError("");

      const response = await fetch(`${API}/staff/services`, {
        headers,
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Unable to load services.");
      }

      setServices(data.services || []);
    } catch (err) {
      setError(err.message || "Unable to connect to the server.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchServices();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openAddModal = () => {
    setEditingId(null);
    setForm(emptyForm);
    setError("");
    setShowModal(true);
  };

  const openEditModal = (service) => {
    setEditingId(service.service_id);
    setForm({
      service_name: service.service_name || "",
      description: service.description || "",
      price: service.price ?? "",
      duration_minutes: service.duration_minutes ?? 30,
      status: service.status || "active",
    });
    setError("");
    setShowModal(true);
  };

  const closeModal = () => {
    setShowModal(false);
    setEditingId(null);
    setForm(emptyForm);
    setError("");
  };

  const handleChange = (e) => {
    const { name, value } = e.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!form.service_name.trim()) {
      setError("Please enter the service name.");
      return;
    }

    if (form.price === "" || Number(form.price) < 0) {
      setError("Please enter a valid price.");
      return;
    }

    if (
      form.duration_minutes === "" ||
      Number(form.duration_minutes) < 1
    ) {
      setError("Duration must be at least 1 minute.");
      return;
    }

    try {
      setSaving(true);
      setError("");

      const isEditing = editingId !== null;
      const url = isEditing
        ? `${API}/staff/services/${editingId}`
        : `${API}/staff/services`;

      const response = await fetch(url, {
        method: isEditing ? "PUT" : "POST",
        headers: {
          ...headers,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          service_name: form.service_name.trim(),
          description: form.description.trim() || null,
          price: Number(form.price),
          duration_minutes: Number(form.duration_minutes),
          status: form.status,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        if (data.errors) {
          const firstError = Object.values(data.errors)[0]?.[0];
          throw new Error(firstError || data.message);
        }

        throw new Error(data.message || "Unable to save service.");
      }

      closeModal();
      setSuccess(data.message || "Service saved successfully!");
      await fetchServices();

      setTimeout(() => setSuccess(""), 3000);
    } catch (err) {
      setError(err.message || "Something went wrong.");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (service) => {
    const newStatus =
      service.status === "active" ? "inactive" : "active";

    const confirmed = window.confirm(
      `Are you sure you want to ${
        newStatus === "active" ? "activate" : "deactivate"
      } ${service.service_name}?`
    );

    if (!confirmed) return;

    try {
      setError("");

      const response = await fetch(
        `${API}/staff/services/${service.service_id}`,
        {
          method: "PUT",
          headers: {
            ...headers,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            status: newStatus,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Unable to update service.");
      }

      setSuccess(data.message || "Service status updated!");
      await fetchServices();

      setTimeout(() => setSuccess(""), 3000);
    } catch (err) {
      setError(err.message || "Something went wrong.");
    }
  };

  const handleDelete = async (service) => {
    const confirmed = window.confirm(
      `Deactivate "${service.service_name}"? It will no longer be available as an active service.`
    );

    if (!confirmed) return;

    try {
      setError("");

      const response = await fetch(
        `${API}/staff/services/${service.service_id}`,
        {
          method: "DELETE",
          headers,
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Unable to deactivate service.");
      }

      setSuccess(data.message || "Service deactivated!");
      await fetchServices();

      setTimeout(() => setSuccess(""), 3000);
    } catch (err) {
      setError(err.message || "Something went wrong.");
    }
  };

  const filteredServices = services.filter((service) =>
    service.service_name
      ?.toLowerCase()
      .includes(search.toLowerCase())
  );

  const activeCount = services.filter(
    (service) => service.status === "active"
  ).length;

  const inactiveCount = services.filter(
    (service) => service.status !== "active"
  ).length;

  const formatPrice = (price) =>
    `₱${Number(price || 0).toLocaleString("en-PH", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;

  return (
    <div className="staff-services-page">
      <div className="staff-services-header">
        <div>
          <h1>Dental Services</h1>
          <p>Manage the dental services offered by your clinic.</p>
        </div>

        <button
          className="staff-service-add-btn"
          onClick={openAddModal}
        >
          <i className="fa-solid fa-plus"></i>
          Add Service
        </button>
      </div>

      {success && (
        <div className="staff-service-alert success">
          <i className="fa-solid fa-circle-check"></i>
          {success}
        </div>
      )}

      {error && !showModal && (
        <div className="staff-service-alert error">
          <i className="fa-solid fa-circle-exclamation"></i>
          {error}
          <button onClick={() => setError("")}>×</button>
        </div>
      )}

      <div className="staff-service-summary">
        <div className="staff-service-summary-card">
          <div className="staff-service-summary-icon blue">
            <i className="fa-solid fa-tooth"></i>
          </div>
          <div>
            <span>Total Services</span>
            <h2>{services.length}</h2>
          </div>
        </div>

        <div className="staff-service-summary-card">
          <div className="staff-service-summary-icon green">
            <i className="fa-solid fa-circle-check"></i>
          </div>
          <div>
            <span>Active Services</span>
            <h2>{activeCount}</h2>
          </div>
        </div>

        <div className="staff-service-summary-card">
          <div className="staff-service-summary-icon orange">
            <i className="fa-solid fa-ban"></i>
          </div>
          <div>
            <span>Inactive Services</span>
            <h2>{inactiveCount}</h2>
          </div>
        </div>
      </div>

      <div className="staff-service-content">
        <div className="staff-service-toolbar">
          <div>
            <h2>Service List</h2>
            <p>View and manage all clinic services.</p>
          </div>

          <div className="staff-service-search">
            <i className="fa-solid fa-magnifying-glass"></i>
            <input
              type="text"
              placeholder="Search service..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        {loading ? (
          <div className="staff-service-empty">
            <i className="fa-solid fa-spinner fa-spin"></i>
            <p>Loading services...</p>
          </div>
        ) : filteredServices.length === 0 ? (
          <div className="staff-service-empty">
            <i className="fa-solid fa-tooth"></i>
            <h3>No services found</h3>
            <p>
              {search
                ? "Try searching for another service."
                : "Click Add Service to create your first dental service."}
            </p>
          </div>
        ) : (
          <div className="staff-service-table-wrapper">
            <table className="staff-service-table">
              <thead>
                <tr>
                  <th>Service Name</th>
                  <th>Description</th>
                  <th>Price</th>
                  <th>Duration</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>
                {filteredServices.map((service) => (
                  <tr key={service.service_id}>
                    <td>
                      <strong>{service.service_name}</strong>
                    </td>

                    <td className="staff-service-description">
                      {service.description || "No description"}
                    </td>

                    <td className="staff-service-price">
                      {formatPrice(service.price)}
                    </td>

                    <td>{service.duration_minutes} mins</td>

                    <td>
                      <span
                        className={`staff-service-status ${
                          service.status === "active"
                            ? "active"
                            : "inactive"
                        }`}
                      >
                        {service.status}
                      </span>
                    </td>

                    <td>
                      <div className="staff-service-actions">
                        <button
                          className="edit"
                          title="Edit service"
                          onClick={() => openEditModal(service)}
                        >
                          <i className="fa-solid fa-pen"></i>
                        </button>

                        <button
                          className="toggle"
                          title={
                            service.status === "active"
                              ? "Deactivate"
                              : "Activate"
                          }
                          onClick={() => handleToggleStatus(service)}
                        >
                          <i
                            className={`fa-solid ${
                              service.status === "active"
                                ? "fa-toggle-on"
                                : "fa-toggle-off"
                            }`}
                          ></i>
                        </button>

                        <button
                          className="delete"
                          title="Deactivate service"
                          onClick={() => handleDelete(service)}
                        >
                          <i className="fa-solid fa-trash"></i>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showModal && (
        <div
          className="staff-service-modal-overlay"
          onClick={closeModal}
        >
          <div
            className="staff-service-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="staff-service-modal-header">
              <div>
                <h2>
                  {editingId ? "Edit Service" : "Add New Service"}
                </h2>
                <p>
                  Enter the details of the dental service.
                </p>
              </div>

              <button onClick={closeModal} type="button">
                ×
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <div className="staff-service-form-group">
                <label>Service Name *</label>
                <input
                  type="text"
                  name="service_name"
                  placeholder="e.g. Oral Prophylaxis"
                  value={form.service_name}
                  onChange={handleChange}
                  required
                  maxLength={255}
                />
              </div>

              <div className="staff-service-form-group">
                <label>Description</label>
                <textarea
                  name="description"
                  placeholder="Enter service description..."
                  value={form.description}
                  onChange={handleChange}
                  rows="3"
                />
              </div>

              <div className="staff-service-form-row">
                <div className="staff-service-form-group">
                  <label>Price (₱) *</label>
                  <input
                    type="number"
                    name="price"
                    placeholder="0.00"
                    value={form.price}
                    onChange={handleChange}
                    min="0"
                    step="0.01"
                    required
                  />
                </div>

                <div className="staff-service-form-group">
                  <label>Duration (minutes) *</label>
                  <input
                    type="number"
                    name="duration_minutes"
                    placeholder="30"
                    value={form.duration_minutes}
                    onChange={handleChange}
                    min="1"
                    required
                  />
                </div>
              </div>

              <div className="staff-service-form-group">
                <label>Status</label>
                <select
                  name="status"
                  value={form.status}
                  onChange={handleChange}
                >
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </div>

              {error && (
                <div className="staff-service-modal-error">
                  {error}
                </div>
              )}

              <div className="staff-service-modal-actions">
                <button
                  type="button"
                  className="cancel"
                  onClick={closeModal}
                  disabled={saving}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="save"
                  disabled={saving}
                >
                  {saving ? (
                    <>
                      <i className="fa-solid fa-spinner fa-spin"></i>
                      Saving...
                    </>
                  ) : (
                    <>
                      <i className="fa-solid fa-floppy-disk"></i>
                      {editingId ? "Save Changes" : "Add Service"}
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default StaffServices;
