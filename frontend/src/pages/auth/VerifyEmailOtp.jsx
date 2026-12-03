
import { useState, useRef } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';

function VerifyEmailOtp() {
  const navigate = useNavigate();
  const location = useLocation();

  const email = location.state?.email || '';

  const [otp, setOtp] = useState(['', '', '', '', '', '']);
  const [errorMessage, setErrorMessage] = useState('');
  const [loading, setLoading] = useState(false);

  const inputRefs = useRef([]);

  const otpValue = otp.join('');

  function handleOtpChange(value, index) {
    const digit = value.replace(/\D/g, '').slice(-1);

    const updatedOtp = [...otp];
    updatedOtp[index] = digit;

    setOtp(updatedOtp);
    setErrorMessage('');

    if (digit && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  }

  function handleKeyDown(event, index) {
    if (
      event.key === 'Backspace' &&
      !otp[index] &&
      index > 0
    ) {
      inputRefs.current[index - 1]?.focus();
    }

    if (
      event.key === 'ArrowLeft' &&
      index > 0
    ) {
      inputRefs.current[index - 1]?.focus();
    }

    if (
      event.key === 'ArrowRight' &&
      index < 5
    ) {
      inputRefs.current[index + 1]?.focus();
    }
  }

  function handlePaste(event) {
    event.preventDefault();

    const pasted = event.clipboardData
      .getData('text')
      .replace(/\D/g, '')
      .slice(0, 6);

    if (!pasted) return;

    const updatedOtp = ['', '', '', '', '', ''];

    pasted.split('').forEach((digit, index) => {
      updatedOtp[index] = digit;
    });

    setOtp(updatedOtp);
    setErrorMessage('');

    const nextIndex = Math.min(pasted.length, 5);

    inputRefs.current[nextIndex]?.focus();
  }

  async function handleSubmit(event) {
    event.preventDefault();

    setErrorMessage('');

    if (!email) {
      setErrorMessage(
        'Email address is missing. Please register again.'
      );
      return;
    }

    if (otpValue.length !== 6) {
      setErrorMessage('Please enter the complete 6-digit OTP.');
      return;
    }

    setLoading(true);

    try {
      const API_URL =
        import.meta.env.VITE_API_URL ||
        'http://127.0.0.1:8000';

      const response = await fetch(
        `${API_URL}/api/verify-email-otp`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({
            email,
            otp: otpValue,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        setErrorMessage(
          data.message || 'OTP verification failed.'
        );

        if (response.status === 422) {
          setOtp(['', '', '', '', '', '']);
          inputRefs.current[0]?.focus();
        }

        return;
      }

      navigate('/Login', {
        replace: true,
        state: {
          message:
            'Email verified successfully! You can now log in.',
        },
      });

    } catch (error) {
      console.error('OTP verification error:', error);

      setErrorMessage(
        'Cannot connect to the server. Please make sure Laravel is running.'
      );

    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="auth-container">
      <section className="login-card otp-card">

        <Link to="/Register" className="back-link">
          ← Back
        </Link>

        <div className="logo-container">
          <img
            src="https://i.pinimg.com/736x/4f/0c/05/4f0c05eb95fdfd934b44d297e988fc73.jpg"
            alt="DentalSmart Tooth Logo"
            className="logo"
          />
        </div>

        <h1 className="title">
          Verify Your Email
        </h1>

        <p className="subtitle">
          We sent a 6-digit verification code to
        </p>

        <p className="otp-email">
          {email || 'your email address'}
        </p>

        {errorMessage && (
          <p className="error-message" role="alert">
            <span className="error-icon" aria-hidden="true">
              ⓘ
            </span>
            {errorMessage}
          </p>
        )}

        <form onSubmit={handleSubmit}>
          <div className="otp-input-container">
            {otp.map((digit, index) => (
              <input
                key={index}
                ref={(element) => {
                  inputRefs.current[index] = element;
                }}
                className="otp-input"
                type="text"
                inputMode="numeric"
                autoComplete={
                  index === 0 ? 'one-time-code' : 'off'
                }
                maxLength={1}
                value={digit}
                onChange={(event) =>
                  handleOtpChange(event.target.value, index)
                }
                onKeyDown={(event) =>
                  handleKeyDown(event, index)
                }
                onPaste={handlePaste}
                aria-label={`OTP digit ${index + 1}`}
                required
              />
            ))}
          </div>

          <p className="otp-expiry">
            Your verification code expires in 5 minutes.
          </p>

          <button
            className="login-button"
            type="submit"
            disabled={loading || otpValue.length !== 6}
          >
            {loading ? 'Verifying...' : 'Verify Email'}
          </button>
        </form>

        <p className="auth-footer otp-footer">
          Already verified?{' '}
          <Link to="/Login">
            Login
          </Link>
        </p>

      </section>
    </main>
  );
}

export default VerifyEmailOtp;
