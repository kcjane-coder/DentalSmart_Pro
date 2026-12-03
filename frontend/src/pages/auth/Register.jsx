
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';

function Register() {
  const navigate = useNavigate();

  const [formData, setFormData] = useState({
    first_name: '',
    last_name: '',
    email_or_phone: '',
    gender: '',
    DOB: '',
    password: '',
    password_confirmation: '',
  });

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [generalError, setGeneralError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [loading, setLoading] = useState(false);

  function handleChange(event) {
    const { name, value } = event.target;

    setFormData((previousData) => ({
      ...previousData,
      [name]: value,
    }));

    setFieldErrors((previousErrors) => ({
      ...previousErrors,
      [name]: '',
    }));

    setGeneralError('');
    setSuccessMessage('');
  }

  function getInputClass(field) {
    return `form-input ${fieldErrors[field] ? 'input-error' : ''}`;
  }

  async function handleSubmit(event) {
    event.preventDefault();

    setFieldErrors({});
    setGeneralError('');
    setSuccessMessage('');

    const errors = {};
    const email = formData.email_or_phone.trim().toLowerCase();

    // FIRST NAME
    if (!formData.first_name.trim()) {
      errors.first_name = 'First Name is required.';
    }

    // LAST NAME
    if (!formData.last_name.trim()) {
      errors.last_name = 'Last Name is required.';
    }

    // EMAIL REQUIRED FOR OTP
    if (!email) {
      errors.email_or_phone = 'Email address is required.';
    } else if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    ) {
      errors.email_or_phone =
        'Enter a valid email address. Email is required for OTP verification.';
    }

    // GENDER
    if (!formData.gender) {
      errors.gender = 'Please select your gender.';
    }

    // DATE OF BIRTH
    if (!formData.DOB) {
      errors.DOB = 'Date of Birth is required.';
    } else {
      const selectedDate = new Date(`${formData.DOB}T00:00:00`);
      const today = new Date();

      today.setHours(0, 0, 0, 0);

      if (selectedDate >= today) {
        errors.DOB = 'Date of Birth must be before today.';
      }
    }

    // PASSWORD
    if (!formData.password) {
      errors.password = 'Password is required.';
    } else if (formData.password.length < 8) {
      errors.password = 'Password must be at least 8 characters.';
    }

    // CONFIRM PASSWORD
    if (!formData.password_confirmation) {
      errors.password_confirmation =
        'Please confirm your password.';
    } else if (
      formData.password !== formData.password_confirmation
    ) {
      errors.password_confirmation = 'Passwords do not match.';
    }

    // DISPLAY VALIDATION ERRORS
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setLoading(true);

    try {
      const API_URL =
        import.meta.env.VITE_API_URL ||
        'http://127.0.0.1:8000';

      // EMAIL-ONLY REGISTRATION FOR OTP
      const payload = {
        first_name: formData.first_name.trim(),
        last_name: formData.last_name.trim(),
        email: email,
        phone_number: null,
        gender: formData.gender,
        date_of_birth: formData.DOB,
        password: formData.password,
        password_confirmation:
          formData.password_confirmation,
      };

      const response = await fetch(
        `${API_URL}/api/register`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify(payload),
        }
      );

      const data = await response.json();

      // BACKEND VALIDATION ERRORS
      if (!response.ok) {
        if (data.errors) {
          const backendFieldMap = {
            first_name: 'first_name',
            last_name: 'last_name',
            email: 'email_or_phone',
            phone_number: 'email_or_phone',
            gender: 'gender',
            date_of_birth: 'DOB',
            password: 'password',
            password_confirmation:
              'password_confirmation',
          };

          const mappedErrors = {};

          Object.entries(data.errors).forEach(
            ([field, messages]) => {
              const mappedField =
                backendFieldMap[field];

              const message = Array.isArray(messages)
                ? messages[0]
                : messages;

              if (mappedField) {
                mappedErrors[mappedField] = message;
              } else {
                setGeneralError(message);
              }
            }
          );

          if (Object.keys(mappedErrors).length > 0) {
            setFieldErrors(mappedErrors);
          } else {
            setGeneralError(
              data.message || 'Registration failed.'
            );
          }
        } else {
          setGeneralError(
            data.message || 'Registration failed.'
          );
        }

        return;
      }

      // REGISTRATION SUCCESSFUL
      // Backend sends email, not token or user.
      if (!data.email) {
        setGeneralError(
          'Registration succeeded, but the email address was not returned by the server.'
        );
        return;
      }

      setSuccessMessage(
        'Account created! Redirecting to email verification...'
      );

      // GO TO OTP INPUT PAGE
      navigate('/VerifyEmailOtp', {
        replace: true,
        state: {
          email: data.email,
        },
      });

    } catch (error) {
      console.error('Registration error:', error);

      setGeneralError(
        'Cannot connect to the server. Please make sure Laravel is running.'
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="auth-container">
      <section className="auth-card">

        <Link to="/" className="back-link">
          ← Back
        </Link>

        <div className="logo-container">
          <img
            src="https://i.pinimg.com/736x/4f/0c/05/4f0c05eb95fdfd934b44d297e988fc73.jpg"
            alt="DentalSmart Tooth Logo"
            className="logo"
          />
        </div>

        <h1 className="auth-title">
          Create Account
        </h1>

        <p className="auth-subtitle">
          Register for your DentalSmart account
        </p>

        {generalError && (
          <p className="error-message" role="alert">
            <span className="error-icon" aria-hidden="true">
              ⓘ
            </span>
            {generalError}
          </p>
        )}

        {successMessage && (
          <p className="success-message" role="status">
            {successMessage}
          </p>
        )}

        <form onSubmit={handleSubmit} noValidate>

          {/* FIRST NAME */}
          <div className="form-group">
            <label
              className="form-label"
              htmlFor="register-first-name"
            >
              First Name{' '}
              <span className="required-asterisk">*</span>
            </label>

            <input
              className={getInputClass('first_name')}
              type="text"
              id="register-first-name"
              name="first_name"
              placeholder="Enter your first name"
              value={formData.first_name}
              onChange={handleChange}
              autoComplete="given-name"
            />

            {fieldErrors.first_name && (
              <p className="error-message" role="alert">
                <span className="error-icon">ⓘ</span>
                {fieldErrors.first_name}
              </p>
            )}
          </div>

          {/* LAST NAME */}
          <div className="form-group">
            <label
              className="form-label"
              htmlFor="register-last-name"
            >
              Last Name{' '}
              <span className="required-asterisk">*</span>
            </label>

            <input
              className={getInputClass('last_name')}
              type="text"
              id="register-last-name"
              name="last_name"
              placeholder="Enter your last name"
              value={formData.last_name}
              onChange={handleChange}
              autoComplete="family-name"
            />

            {fieldErrors.last_name && (
              <p className="error-message" role="alert">
                <span className="error-icon">ⓘ</span>
                {fieldErrors.last_name}
              </p>
            )}
          </div>

          {/* EMAIL ADDRESS */}
          <div className="form-group">
            <label
              className="form-label"
              htmlFor="register-email-phone"
            >
              Email Address{' '}
              <span className="required-asterisk">*</span>
            </label>

            <input
              className={getInputClass('email_or_phone')}
              type="email"
              id="register-email-phone"
              name="email_or_phone"
              placeholder="Enter your email address"
              value={formData.email_or_phone}
              onChange={handleChange}
              autoComplete="email"
            />

            {fieldErrors.email_or_phone && (
              <p className="error-message" role="alert">
                <span className="error-icon">ⓘ</span>
                {fieldErrors.email_or_phone}
              </p>
            )}
          </div>

          {/* GENDER */}
          <div className="form-group">
            <label
              className="form-label"
              htmlFor="register-gender"
            >
              Gender{' '}
              <span className="required-asterisk">*</span>
            </label>

            <select
              className={getInputClass('gender')}
              id="register-gender"
              name="gender"
              value={formData.gender}
              onChange={handleChange}
            >
              <option value="">Select Gender</option>
              <option value="Male">Male</option>
              <option value="Female">Female</option>
              <option value="Prefer not to say">
                Prefer not to say
              </option>
            </select>

            {fieldErrors.gender && (
              <p className="error-message" role="alert">
                <span className="error-icon">ⓘ</span>
                {fieldErrors.gender}
              </p>
            )}
          </div>

          {/* DATE OF BIRTH */}
          <div className="form-group">
            <label
              className="form-label"
              htmlFor="register-dob"
            >
              Date of Birth{' '}
              <span className="required-asterisk">*</span>
            </label>

            <input
              className={getInputClass('DOB')}
              type="date"
              id="register-dob"
              name="DOB"
              value={formData.DOB}
              onChange={handleChange}
            />

            {fieldErrors.DOB && (
              <p className="error-message" role="alert">
                <span className="error-icon">ⓘ</span>
                {fieldErrors.DOB}
              </p>
            )}
          </div>

          {/* PASSWORD */}
          <div className="form-group">
            <label
              className="form-label"
              htmlFor="register-password"
            >
              Password{' '}
              <span className="required-asterisk">*</span>
            </label>

            <div className="password-wrapper">
              <input
                className={getInputClass('password')}
                type={showPassword ? 'text' : 'password'}
                id="register-password"
                name="password"
                placeholder="Create a password"
                value={formData.password}
                onChange={handleChange}
                autoComplete="new-password"
                minLength={8}
              />

              <button
                className="toggle-password"
                type="button"
                onClick={() =>
                  setShowPassword(!showPassword)
                }
                aria-label={
                  showPassword ? 'Hide password' : 'Show password'
                }
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>

            {fieldErrors.password && (
              <p className="error-message" role="alert">
                <span className="error-icon">ⓘ</span>
                {fieldErrors.password}
              </p>
            )}
          </div>

          {/* CONFIRM PASSWORD */}
          <div className="form-group">
            <label
              className="form-label"
              htmlFor="register-password-confirmation"
            >
              Confirm Password{' '}
              <span className="required-asterisk">*</span>
            </label>

            <div className="password-wrapper">
              <input
                className={getInputClass(
                  'password_confirmation'
                )}
                type={
                  showConfirmPassword ? 'text' : 'password'
                }
                id="register-password-confirmation"
                name="password_confirmation"
                placeholder="Confirm your password"
                value={formData.password_confirmation}
                onChange={handleChange}
                autoComplete="new-password"
                minLength={8}
              />

              <button
                className="toggle-password"
                type="button"
                onClick={() =>
                  setShowConfirmPassword(
                    !showConfirmPassword
                  )
                }
                aria-label={
                  showConfirmPassword
                    ? 'Hide password'
                    : 'Show password'
                }
              >
                {showConfirmPassword ? 'Hide' : 'Show'}
              </button>
            </div>

            {fieldErrors.password_confirmation && (
              <p className="error-message" role="alert">
                <span className="error-icon">ⓘ</span>
                {fieldErrors.password_confirmation}
              </p>
            )}
          </div>

          {/* REGISTER BUTTON */}
          <button
            className="auth-button"
            type="submit"
            disabled={loading}
          >
            {loading
              ? 'Creating Account...'
              : 'Create Account'}
          </button>

        </form>

        <p className="auth-footer">
          Already have an account?{' '}
          <Link to="/Login">Login</Link>
        </p>

      </section>
    </main>
  );
}

export default Register;
