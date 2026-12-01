
import { useState } from "react";
import { Link } from "react-router-dom";
import "../../App.css";

const API_URL = "http://127.0.0.1:8000";

function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();

    setMessage("");
    setError("");
    setLoading(true);

    try {
      const response = await fetch(`${API_URL}/api/forgot-password`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({ email }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Something went wrong.");
      }

      setMessage(data.message);
    } catch (err) {
      setError(err.message || "Unable to send reset link.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="forgot-password-page">
      <div className="forgot-password-card">

        <div className="forgot-password-icon">
          <span>✉</span>
        </div>

        <h1>Forgot Password?</h1>

        <p className="forgot-password-description">
          No worries! Enter your email address and
          we'll send you a password reset link.
        </p>

        {message && (
          <div className="forgot-success-message">
            {message}
          </div>
        )}

        {error && (
          <div className="forgot-error-message">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <label htmlFor="forgot-email">
            Email Address
          </label>

          <input
            id="forgot-email"
            type="email"
            placeholder="Enter your registered email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />

          <button
            type="submit"
            disabled={loading}
          >
            {loading ? "Sending..." : "Send Reset Link"}
          </button>
        </form>

        <Link to="/Login" className="forgot-back-link">
          ← Back to Login
        </Link>

      </div>
    </div>
  );
}

export default ForgotPassword;
