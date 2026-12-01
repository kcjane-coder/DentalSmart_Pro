
import { useEffect, useState } from 'react';

function DentistPatient() {
  const [patients, setPatients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');

  const API_URL =
    import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000';

  // FORMAT DATE
  const formatDate = (date) => {
    if (!date) return 'N/A';

    const parsedDate = new Date(date);

    if (Number.isNaN(parsedDate.getTime())) {
      return 'N/A';
    }

    return parsedDate.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  };

  // FETCH MY PATIENTS
  const fetchPatients = async () => {
    try {
      setLoading(true);
      setError('');

      const token = sessionStorage.getItem('auth_token');

      if (!token) {
        throw new Error('Please log in again.');
      }

      const response = await fetch(
        `${API_URL}/api/dentist/patients`,
        {
          method: 'GET',
          headers: {
            Accept: 'application/json',
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message || 'Failed to load your patients.'
        );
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
      setPatients([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPatients();
  }, []);

  // SEARCH PATIENTS
  const filteredPatients = patients.filter((patient) => {
    const user = patient.user || patient;

    const search = searchTerm.toLowerCase().trim();

    const fullName = `${user.first_name || ''} ${
      user.last_name || ''
    }`.toLowerCase();

    const email = (user.email || '').toLowerCase();
    const phone = (user.phone_number || '').toLowerCase();
    const gender = (user.gender || patient.gender || '').toLowerCase();
    const dateOfBirth = (
      user.date_of_birth || patient.date_of_birth || ''
    ).toLowerCase();

    const patientId = String(
      patient.patient_id || patient.id || ''
    ).toLowerCase();

    return (
      fullName.includes(search) ||
      email.includes(search) ||
      phone.includes(search) ||
      gender.includes(search) ||
      dateOfBirth.includes(search) ||
      patientId.includes(search)
    );
  });

  return (
    <div className="admin-users">

      {/* PAGE HEADER */}
      <div className="admin-users-header">
        <div>
          <h1>My Patients</h1>
          <p>View patients who have appointments with you.</p>
        </div>
      </div>

      {/* ERROR MESSAGE */}
      {error && (
        <p className="error-message">
          {error}
        </p>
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
        <p>Loading your patients...</p>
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
                  <th>Last Appointment</th>
                </tr>
              </thead>

              <tbody>
                {filteredPatients.length > 0 ? (
                  filteredPatients.map((patient) => {
                    const user = patient.user || patient;

                    return (
                      <tr
                        key={
                          patient.patient_id ||
                          patient.id
                        }
                      >
                        <td>
                          {patient.patient_id || patient.id || 'N/A'}
                        </td>

                        <td>
                          {user.first_name || ''}{' '}
                          {user.last_name || ''}
                        </td>

                        <td>
                          {user.email || 'N/A'}
                        </td>

                        <td>
                          {user.phone_number || 'N/A'}
                        </td>

                        <td>
                          {user.gender || patient.gender || 'N/A'}
                        </td>

                        <td>
                          {formatDate(
                            user.date_of_birth ||
                            patient.date_of_birth
                          )}
                        </td>

                        <td>
                          {formatDate(patient.last_appointment)}
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan="7">
                      {searchTerm
                        ? 'No matching patients found.'
                        : 'You do not have any patients yet.'}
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

export default DentistPatient;
