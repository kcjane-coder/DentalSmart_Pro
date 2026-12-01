
import { useState, useRef, useEffect } from "react";
import "../../App.css";

const API = "http://127.0.0.1:8000/api";

function AIAssistance() {
  const [messages, setMessages] = useState([
    {
      sender: "ai",
      text: "Hello! Welcome to DentalSmart! 🦷 I'm your AI Appointment Assistant. Please choose the dental service you need from the available services below. I'll help you find an available dentist and appointment schedule."
    }
  ]);

  const [services, setServices] = useState([]);
  const [selectedServiceId, setSelectedServiceId] = useState("");
  const [servicesLoading, setServicesLoading] = useState(true);
  const [serviceError, setServiceError] = useState("");

  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const messagesEndRef = useRef(null);

  // ========================================
  // FETCH ACTIVE SERVICES FROM DATABASE
  // ========================================

  useEffect(() => {
    const fetchServices = async () => {
      try {
        const token =
          sessionStorage.getItem("auth_token") ||
          sessionStorage.getItem("token");

        if (!token) {
          throw new Error("Your session has expired. Please log in again.");
        }

        const response = await fetch(`${API}/ai-services`, {
          method: "GET",
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${token}`
          }
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(
            data.message || "Unable to load available services."
          );
        }

        const serviceList = Array.isArray(data)
          ? data
          : data.services || [];

        setServices(serviceList);

        if (serviceList.length === 0) {
          setServiceError("There are currently no available dental services.");
        }
      } catch (error) {
        setServiceError(error.message);
      } finally {
        setServicesLoading(false);
      }
    };

    fetchServices();
  }, []);

  // ========================================
  // AUTO SCROLL
  // ========================================

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({
      behavior: "smooth"
    });
  }, [messages, loading, servicesLoading]);

  // ========================================
  // SELECT SERVICE
  // ========================================

  const selectService = (service) => {
    if (loading) return;

    setSelectedServiceId(String(service.service_id));

    setMessages((prev) => [
      ...prev,
      {
        sender: "user",
        text: `I want ${service.service_name}.`
      },
      {
        sender: "ai",
        text: `Great choice! 🦷 You selected ${service.service_name}. The estimated appointment duration is ${service.duration_minutes} minutes. The price is ₱${Number(
          service.price || 0
        ).toLocaleString("en-PH", {
          minimumFractionDigits: 2
        })}. You can now tell me your preferred appointment date, and I'll check the available dentist schedules.`
      }
    ]);
  };

  // ========================================
  // SEND MESSAGE TO AI
  // ========================================

  const sendMessage = async (e, quickMessage = null) => {
    if (e) e.preventDefault();

    const userMessage = (quickMessage ?? message).trim();

    if (!userMessage || loading) return;

    if (!selectedServiceId) {
      setMessages((prev) => [
        ...prev,
        {
          sender: "ai",
          text: "Please choose a dental service first before searching for available appointments."
        }
      ]);
      return;
    }

    setMessages((prev) => [
      ...prev,
      {
        sender: "user",
        text: userMessage
      }
    ]);

    setMessage("");
    setLoading(true);

    try {
      const token =
        sessionStorage.getItem("auth_token") ||
        sessionStorage.getItem("token");

      if (!token) {
        throw new Error("Your session has expired. Please log in again.");
      }

      const response = await fetch(`${API}/ai-book-assistant`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          message: userMessage,
          service_id: Number(selectedServiceId)
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.reply ||
          data.message ||
          "Unable to process your request."
        );
      }

      setMessages((prev) => [
        ...prev,
        {
          sender: "ai",
          text: data.reply || "Please try again.",
          schedules:
            data.available_slots ||
            data.suggestions ||
            (data.slot ? [data.slot] : []),
          appointment: data.appointment || null
        }
      ]);
    } catch (error) {
      setMessages((prev) => [
        ...prev,
        {
          sender: "ai",
          text:
            error.message ||
            "Unable to connect to DentalSmart server."
        }
      ]);
    } finally {
      setLoading(false);
    }
  };

  // ========================================
  // QUICK QUESTIONS
  // ========================================

  const quickQuestions = [
    "Show available appointments tomorrow",
    "I want to book tomorrow",
    "How can I book an appointment?"
  ];

  const selectedService = services.find(
    (service) =>
      String(service.service_id) === String(selectedServiceId)
  );

  // ========================================
  // RENDER
  // ========================================

  return (
    <div className="dental-ai-page">
      <div className="dental-ai-chat-card">

        {/* CHAT HEADER */}
        <div className="dental-ai-chat-header">
          <div className="dental-ai-profile">
            <div className="dental-ai-profile-icon">
              🦷
            </div>

            <div>
              <h3>DentalSmart Assistant</h3>
              <span>
                <i></i> Ready to assist you
              </span>
            </div>
          </div>

          <div className="dental-ai-chat-tag">
            AI SUPPORT
          </div>
        </div>

        {/* CHAT BODY */}
        <div className="dental-ai-chat-body">

          <div className="dental-ai-date-divider">
            <span>START YOUR CONVERSATION</span>
          </div>

          {messages.map((msg, index) => (
            <div
              key={index}
              className={`dental-ai-message-row ${msg.sender}`}
            >

              {msg.sender === "ai" && (
                <div className="dental-ai-message-avatar">
                  🦷
                </div>
              )}

              <div className="dental-ai-message-content">

                <span className="dental-ai-sender">
                  {msg.sender === "ai"
                    ? "DentalSmart AI"
                    : "You"}
                </span>

                {/* PATIENT MESSAGE */}
                {msg.sender === "user" && (
                  <div className="dental-ai-bubble user">
                    {msg.text}
                  </div>
                )}

                {/* AI REPLY */}
                {msg.sender === "ai" && (
                  <div className="dental-ai-reply-card">

                    {/* AI HEADER */}
                    <div className="dental-ai-reply-card-header">
                      <div className="dental-ai-reply-icon">
                        ✦
                      </div>

                      <div>
                        <strong>DentalSmart Assistant</strong>
                        <span>Appointment Assistance</span>
                      </div>
                    </div>

                    {/* AI MESSAGE */}
                    {msg.text && (
                      <div className="dental-ai-reply-text">
                        {msg.text}
                      </div>
                    )}

                    {/* =================================
                        AI DENTAL SERVICE CARDS
                    ================================= */}

                    {index === 0 && (
                      <div
                        className="dental-ai-schedule-section"
                        style={{ marginTop: "15px" }}
                      >

                        <div className="dental-ai-schedule-heading">
                          <strong>
                            Choose a Dental Service
                          </strong>

                          <span>
                            {services.length} service(s)
                          </span>
                        </div>

                        {servicesLoading && (
                          <p style={{
                            padding: "15px",
                            color: "#64748b",
                            fontSize: "13px"
                          }}>
                            Loading dental services...
                          </p>
                        )}

                        {!servicesLoading && serviceError && (
                          <p style={{
                            padding: "15px",
                            color: "#dc2626",
                            fontSize: "13px"
                          }}>
                            {serviceError}
                          </p>
                        )}

                        {!servicesLoading &&
                          !serviceError &&
                          services.map((service) => {
                            const isSelected =
                              String(selectedServiceId) ===
                              String(service.service_id);

                            return (
                              <div
                                key={service.service_id}
                                className="dental-ai-schedule-item"
                                style={{
                                  border: isSelected
                                    ? "2px solid #2563eb"
                                    : "1px solid #e2e8f0",
                                  background: isSelected
                                    ? "#eff6ff"
                                    : "#ffffff",
                                  borderRadius: "10px",
                                  marginBottom: "10px",
                                  padding: "13px"
                                }}
                              >

                                <div className="dental-ai-schedule-icon">
                                  🦷
                                </div>

                                <div className="dental-ai-schedule-info">

                                  <strong>
                                    {service.service_name}
                                  </strong>

                                  <span>
                                    ⏱ Duration:{" "}
                                    {service.duration_minutes} minutes
                                  </span>

                                  <span>
                                    💰 Price: ₱
                                    {Number(
                                      service.price || 0
                                    ).toLocaleString("en-PH", {
                                      minimumFractionDigits: 2
                                    })}
                                  </span>

                                  {isSelected && (
                                    <span
                                      style={{
                                        color: "#2563eb",
                                        fontWeight: 600
                                      }}
                                    >
                                      ✓ Selected
                                    </span>
                                  )}

                                </div>

                                <button
                                  type="button"
                                  className="dental-ai-book-slot-button"
                                  disabled={loading}
                                  onClick={() =>
                                    selectService(service)
                                  }
                                >
                                  {isSelected ? "Selected" : "Choose"}
                                </button>

                              </div>
                            );
                          })}
                      </div>
                    )}

                    {/* SELECTED SERVICE INFORMATION */}
                    {msg.appointment == null &&
                      msg.sender === "ai" &&
                      index === messages.length - 1 &&
                      selectedService && (
                        <div
                          style={{
                            marginTop: "12px",
                            padding: "12px",
                            background: "#f0f9ff",
                            border: "1px solid #bae6fd",
                            borderRadius: "8px",
                            fontSize: "13px"
                          }}
                        >
                          <strong>Currently Selected Service</strong>

                          <p style={{ margin: "5px 0 0" }}>
                            {selectedService.service_name}
                          </p>

                          <p style={{ margin: "4px 0 0" }}>
                            Duration: {selectedService.duration_minutes} minutes
                          </p>
                        </div>
                      )}

                    {/* =================================
                        AVAILABLE SCHEDULES AND TIMES
                    ================================= */}

                    {msg.schedules?.length > 0 && (
                      <div className="dental-ai-schedule-section">

                        <div className="dental-ai-schedule-heading">
                          <strong>
                            {msg.schedules[0]?.type === "schedule"
                              ? "Available Dentist Schedules"
                              : "Available Appointment Times"}
                          </strong>

                          <span>
                            {msg.schedules.length} result(s)
                          </span>
                        </div>

                        {msg.schedules.map((slot, slotIndex) => {
                          const isSchedule =
                            slot.type === "schedule";

                          return (
                            <div
                              className="dental-ai-schedule-item"
                              key={`${
                                slot.schedule_id ||
                                slot.dentist_id ||
                                slot.time
                              }-${slotIndex}`}
                            >

                              <div className="dental-ai-schedule-icon">
                                🦷
                              </div>

                              <div className="dental-ai-schedule-info">

                                <strong>
                                  {slot.dentist_name ||
                                    "Available Dentist"}
                                </strong>

                                <span>
                                  📅 {slot.date}
                                </span>

                                {isSchedule ? (
                                  <>
                                    <span>
                                      ⏰ {slot.start_time} – {slot.end_time}
                                    </span>

                                    <span className="dental-ai-available-label">
                                      <i></i>
                                      {slot.available_count} available time(s)
                                    </span>
                                  </>
                                ) : (
                                  <>
                                    <span>
                                      ⏰ {slot.time}
                                    </span>

                                    <span className="dental-ai-available-label">
                                      <i></i> Available
                                    </span>
                                  </>
                                )}

                              </div>

                              <button
                                type="button"
                                className="dental-ai-book-slot-button"
                                disabled={loading || !selectedServiceId}
                                onClick={() => {
                                  if (isSchedule) {
                                    sendMessage(
                                      null,
                                      `Show available times for ${slot.dentist_name} on ${slot.date}`
                                    );
                                  } else {
                                    sendMessage(
                                      null,
                                      `Book ${slot.dentist_name} on ${slot.date} at ${slot.time}`
                                    );
                                  }
                                }}
                              >
                                {isSchedule ? "View Times" : "Book"}
                              </button>

                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* APPOINTMENT CONFIRMATION */}
                    {msg.appointment && (
                      <div className="dental-ai-booking-success">

                        <div className="dental-ai-success-heading">
                          <span>✓</span>
                          <strong>Appointment Submitted</strong>
                        </div>

                        <p>
                          Appointment ID:{" "}
                          {msg.appointment.appointment_id}
                        </p>

                        {msg.appointment.service_name && (
                          <p>
                            Service: {msg.appointment.service_name}
                          </p>
                        )}

                        <p>
                          Date: {msg.appointment.appointment_date}
                        </p>

                        <p>
                          Time: {msg.appointment.appointment_time}
                        </p>

                        <p>
                          Status:{" "}
                          {msg.appointment.status?.toUpperCase()}
                        </p>

                      </div>
                    )}

                  </div>
                )}
              </div>
            </div>
          ))}

          {/* TYPING INDICATOR */}
          {loading && (
            <div className="dental-ai-message-row ai">

              <div className="dental-ai-message-avatar">
                🦷
              </div>

              <div className="dental-ai-message-content">

                <span className="dental-ai-sender">
                  DentalSmart AI
                </span>

                <div className="dental-ai-reply-card dental-ai-typing-card">
                  <span className="dental-ai-typing-dot"></span>
                  <span className="dental-ai-typing-dot"></span>
                  <span className="dental-ai-typing-dot"></span>
                  <span>Checking dentist schedules...</span>
                </div>

              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* QUICK QUESTIONS */}
        <div className="dental-ai-quick-section">

          <span>QUICK QUESTIONS</span>

          <div className="dental-ai-quick-buttons">

            {quickQuestions.map((question, index) => (
              <button
                key={index}
                type="button"
                disabled={
                  loading ||
                  servicesLoading ||
                  !selectedServiceId
                }
                onClick={() => sendMessage(null, question)}
              >
                {question}
              </button>
            ))}

          </div>
        </div>

        {/* MESSAGE INPUT */}
        <form
          className="dental-ai-input-area"
          onSubmit={sendMessage}
        >

          <div className="dental-ai-input-wrapper">

            <input
              type="text"
              placeholder={
                selectedServiceId
                  ? "Type your message here..."
                  : "Choose a dental service first..."
              }
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              disabled={
                loading ||
                servicesLoading ||
                !selectedServiceId
              }
            />

            <button
              type="submit"
              disabled={
                loading ||
                !message.trim() ||
                !selectedServiceId
              }
              className="dental-ai-send-button"
            >
              Send <span>➤</span>
            </button>

          </div>

          <p className="dental-ai-input-note">
            DentalSmart AI Assistant ·{" "}
            {selectedService
              ? `${selectedService.service_name} · ${selectedService.duration_minutes} minutes`
              : "Select a dental service to continue"}
          </p>

        </form>

      </div>
    </div>
  );
}

export default AIAssistance;
