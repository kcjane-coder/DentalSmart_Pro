
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';

function GoogleCallback() {
    const navigate = useNavigate();
    const started = useRef(false);

    const [message, setMessage] = useState(
        'Verifying your Google account...'
    );

    useEffect(() => {
        // Prevent duplicate requests in React Strict Mode
        if (started.current) return;
        started.current = true;

        async function exchangeCode() {
            const params = new URLSearchParams(
                window.location.search
            );

            const code = params.get('code');
            const googleError = params.get('google_error');

            if (googleError) {
                setMessage(googleError);
                return;
            }

            if (!code) {
                setMessage('Google login code is missing.');
                return;
            }

            window.history.replaceState(
                {},
                document.title,
                window.location.pathname
            );

            const API_URL = (
                import.meta.env.VITE_API_URL ||
                'http://127.0.0.1:8000'
            ).replace(/\/$/, '');

            try {
                setMessage('Connecting to DentalSmart server...');

                const response = await fetch(
                    `${API_URL}/api/google/exchange`,
                    {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                            Accept: 'application/json',
                        },
                        body: JSON.stringify({ code }),
                    }
                );

                const data = await response.json();

                console.log('Google exchange status:', response.status);

                if (!response.ok) {
                    throw new Error(
                        data.message || 'Google login failed.'
                    );
                }

                if (!data.token || !data.user) {
                    throw new Error(
                        'Token or user information is missing.'
                    );
                }

                if (data.user.role !== 'patient') {
                    throw new Error(
                        'This Google account is not a patient account.'
                    );
                }

                // Save authentication information
                sessionStorage.setItem(
                    'auth_token',
                    data.token
                );

                sessionStorage.setItem(
                    'user',
                    JSON.stringify(data.user)
                );

                console.log('Google login successful.');
                console.log('User role:', data.user.role);

                setMessage(
                    'Login successful. Opening Patient Dashboard...'
                );

                navigate('/patient/dashboard', {
                    replace: true,
                });

            } catch (error) {
                console.error('Google callback error:', error);

                sessionStorage.removeItem('auth_token');
                sessionStorage.removeItem('user');

                setMessage(
                    error.message ||
                    'Google authentication failed.'
                );
            }
        }

        exchangeCode();

        // No active=false cleanup here.
        // The first request must be allowed to finish.
    }, [navigate]);

    return (
        <main className="auth-container">
            <section className="login-card">
                <h2>{message}</h2>
                <p>
                    Please wait while DentalSmart verifies
                    your Google account.
                </p>
            </section>
        </main>
    );
}

export default GoogleCallback;
