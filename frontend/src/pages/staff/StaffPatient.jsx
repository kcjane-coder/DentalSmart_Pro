
import { useEffect, useState } from 'react';

function StaffPatient() {
  const [patients, setPatients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [searchTerm, setSearchTerm] = useState('');

  const [showForm, setShowForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const initialForm = {
    first_name: '',
    last_name: '',
    email: '',
    phone_number: '',
    gender: '',
    date_of_birth: '',
    password: '',
    password_confirmation: '',
  };

  const [form, setForm] = useState(initialForm);

  const API_URL =
    import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000';

  // FETCH PATIENTS
  const fetchPatients = async () => {
    try {
      setLoading(true);
      setError('');

      const token = sessionStorage.getItem('auth_token');

      if (!token) {
        throw new Error('Please log in again.');
      }

      const response = await fetch(`${API_URL}/api/staff/patients`, {
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Failed to load patients.');
      }

      setPatients(
        Array.isArray(data)
          ? data
          : data.patients?.data ||
              data.patients ||
              data.data ||
              []
      );
    } catch (err) {
      setError(err.message || 'Unable to load patients.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPatients();
  }, []);

  // HANDLE INPUT CHANGES
  const handleChange = (e) => {
    const { name, value } = e.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  // ADD PATIENT
  const handleSubmit = async (e) => {
    e.preventDefault();

    setSubmitting(true);
    setError('');
    setSuccess('');

    try {
      const token = sessionStorage.getItem('auth_token');

      if (!token) {
        throw new Error('Please log in again.');
      }

      const response = await fetch(`${API_URL}/api/staff/patients`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          first_name: form.first_name.trim(),
          last_name: form.last_name.trim(),
          email: form.email.trim(),
          phone_number: form.phone_number,
          gender: form.gender,
          date_of_birth: form.date_of_birth,
          password: form.password,
          password_confirmation: form.password_confirmation,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        if (data.errors) {
          const validationMessage = Object.values(data.errors)
            .flat()
            .join('\n');

          throw new Error(validationMessage);
        }

        throw new Error(data.message || 'Failed to create patient.');
      }

      setSuccess('Patient account created successfully!');

      setForm(initialForm);
      setShowForm(false);

      await fetchPatients();
    } catch (err) {
      setError(err.message || 'Something went wrong.');
    } finally {
      setSubmitting(false);
    }
  };

  // SEARCH PATIENTS
  const filteredPatients = patients.filter((patient) => {
    const user = patient.user || patient;

    const search = searchTerm.toLowerCase();

    const fullName = `${user.first_name || ''} ${
      user.last_name || ''
    }`.toLowerCase();

    const email = (user.email || '').toLowerCase();
    const phone = (user.phone_number || '').toLowerCase();
    const gender = (patient.gender || '').toLowerCase();
    const DOB = (patient.date_of_birth || '').toLowerCase();

    return (
      fullName.includes(search) ||
      email.includes(search) ||
      phone.includes(search) ||
      gender.includes(search) ||
      DOB.includes(search) ||
      String(patient.patient_id || patient.id || '').includes(search)
    );
  });

  return (
    <div className="admin-users">

      {/* HEADER */}
      <div className="admin-users-header">
        <div>
          <h1>Patient Management</h1>
          <p>View and manage DentalSmart patients.</p>
        </div>

        <button
          type="button"
          className="admin-add-btn"
          onClick={() => {
            setShowForm(!showForm);
            setError('');
            setSuccess('');
          }}
        >
          {showForm ? 'Cancel' : '+ Add Patient'}
        </button>
      </div>

      {/* SUCCESS */}
      {success && <p className="success-message">{success}</p>}

      {/* ERROR */}
      {error && <p className="error-message">{error}</p>}

      {/* ADD PATIENT FORM */}
      {showForm && (
        <div className="admin-dentist-form">
          <h2>Create Patient Account</h2>

          <form onSubmit={handleSubmit}>
            <div className="admin-dentist-form-grid">

              <div>
                <label>First Name</label>
                <input
                  name="first_name"
                  value={form.first_name}
                  onChange={handleChange}
                  required
                />
              </div>

              <div>
                <label>Last Name</label>
                <input
                  name="last_name"
                  value={form.last_name}
                  onChange={handleChange}
                  required
                />
              </div>

              <div>
                <label>Email Address</label>
                <input
                  type="email"
                  name="email"
                  value={form.email}
                  onChange={handleChange}
                  required
                />
              </div>

              <div>
                <label>Phone Number</label>
                <input
                  type="tel"
                  name="phone_number"
                  value={form.phone_number}
                  onChange={handleChange}
                  placeholder="09XXXXXXXXX"
                  maxLength={11}
                />
              </div>

              <div>
                <label>Gender</label>
                <select
                  name="gender"
                  value={form.gender}
                  onChange={handleChange}
                  required
                >
                  <option value="">Select Gender</option>
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Prefer not to say">
                    Prefer not to say
                  </option>
                </select>
              </div>

              <div>
                <label>Date of Birth</label>
                <input
                  type="date"
                  name="date_of_birth"
                  value={form.date_of_birth}
                  onChange={handleChange}
                  required
                />
              </div>

              <div>
                <label>Password</label>
                <input
                  type="password"
                  name="password"
                  value={form.password}
                  onChange={handleChange}
                  minLength={8}
                  required
                />
              </div>

              <div>
                <label>Confirm Password</label>
                <input
                  type="password"
                  name="password_confirmation"
                  value={form.password_confirmation}
                  onChange={handleChange}
                  minLength={8}
                  required
                />
              </div>

            </div>

            <button
              type="submit"
              className="admin-add-btn"
              disabled={submitting}
            >
              {submitting ? 'Creating Account...' : 'Create Patient'}
            </button>
          </form>
        </div>
      )}

      {/* SEARCH */}
      <div className="admin-appointment-filters">
        <input
          type="search"
          placeholder="Search patient, email, phone, or gender..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
        />
      </div>

      {/* PATIENT TABLE */}
      {loading ? (
        <p>Loading patients...</p>
      ) : (
        <>
          <p className="admin-users-count">
            Showing {filteredPatients.length} of {patients.length} patients
          </p>

          <div className="admin-users-table">
            <table>
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Patient Name</th>
                  <th>Email</th>
                  <th>Phone Number</th>
                  <th>Gender</th>
                  <th>Date of Birth</th>
                  <th>Date Registered</th>
                </tr>
              </thead>

              <tbody>
                {filteredPatients.length > 0 ? (
                  filteredPatients.map((patient) => {
                    const user = patient.user || patient;

                    return (
                      <tr key={patient.patient_id || patient.id}>
                        <td>
                          {patient.patient_id || patient.id}
                        </td>

                        <td>
                          {user.first_name} {user.last_name}
                        </td>

                        <td>{user.email || 'N/A'}</td>

                        <td>{user.phone_number || 'N/A'}</td>

                        <td>{patient.gender || 'N/A'}</td>

                        <td>
                          {patient.date_of_birth
                            ? new Date(
                                patient.date_of_birth
                              ).toLocaleDateString()
                            : 'N/A'}
                        </td>

                        <td>
                          {user.created_at
                            ? new Date(
                                user.created_at
                              ).toLocaleDateString()
                            : 'N/A'}
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan="7">
                      No matching patients found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

export default StaffPatient;
