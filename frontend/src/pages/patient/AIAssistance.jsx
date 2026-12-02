
import { useState, useRef, useEffect } from "react";
import "../../App.css";

const API = "http://127.0.0.1:8000/api";

function AIAssistance({ isPopup = false }) {
  const [messages, setMessages] = useState([
    {
      sender: "ai",
      text: "Hello! Welcome to DentalSmart! 🦷 I'm your AI Appointment Assistant. Please choose a dental service first so I can find the correct appointment duration and available dentist schedules.",
      showServices: true
    }
  ]);

  const [services, setServices] = useState([]);
  const [selectedServiceId, setSelectedServiceId] = useState("");
  const [servicesLoading, setServicesLoading] = useState(true);
  const [serviceError, setServiceError] = useState("");

  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const [pendingBooking, setPendingBooking] = useState(null);
  const [bookingSubmitting, setBookingSubmitting] = useState(false);

  const messagesEndRef = useRef(null);

  // ========================================
  // TOKEN
  // ========================================

  const getToken = () => {
    return (
      sessionStorage.getItem("auth_token") ||
      sessionStorage.getItem("token")
    );
  };

  // ========================================
  // FETCH ACTIVE SERVICES
  // ========================================

  useEffect(() => {
    const fetchServices = async () => {
      try {
        const token = getToken();

        if (!token) {
          throw new Error("Your session has expired. Please log in again.");
        }

        const response = await fetch(`${API}/ai-services`, {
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
          setServiceError(
            "There are currently no available dental services."
          );
        } else {
          setServiceError("");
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
  // FORMAT PRICE
  // ========================================

  const formatPrice = (price) => {
    if (
      price === null ||
      price === undefined ||
      price === "" ||
      !Number.isFinite(Number(price))
    ) {
      return "Price unavailable";
    }

    return Number(price).toLocaleString("en-PH", {
      style: "currency",
      currency: "PHP",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  };

  // ========================================
  // SELECTED SERVICE
  // ========================================

  const selectedService = services.find(
    (service) =>
      String(service.service_id) === String(selectedServiceId)
  );

  // ========================================
  // ADD AI MESSAGE
  // ========================================

  const addAIMessage = (content) => {
    setMessages((prev) => [
      ...prev,
      {
        sender: "ai",
        ...content
      }
    ]);
  };

  // ========================================
  // SELECT SERVICE
  // ========================================

  const selectService = (service) => {
    if (loading || bookingSubmitting) return;

    setSelectedServiceId(String(service.service_id));
    setPendingBooking(null);

    setMessages((prev) => [
      ...prev,
      {
        sender: "user",
        text: `I want ${service.service_name}.`
      },
      {
        sender: "ai",
        text: `Great choice! 🦷 You selected ${service.service_name}. The estimated appointment duration is ${service.duration_minutes} minutes. The regular price is ${formatPrice(service.price)}. I will now use this service when checking available dentist schedules and appointment times.`,
        showServices: false,
        selectedService: service
      }
    ]);
  };

  // ========================================
  // SHOW SERVICES
  // ========================================

  const showServices = () => {
    if (loading || servicesLoading || bookingSubmitting) return;

    addAIMessage({
      text: "Please choose a dental service. I will use its appointment duration when checking available slots.",
      showServices: true
    });
  };

  // ========================================
  // SEND MESSAGE TO AI
  // ========================================

  const sendMessage = async (e, quickMessage = null) => {
    if (e) e.preventDefault();

    const userMessage = String(
      quickMessage ?? message
    ).trim();

    if (!userMessage || loading || bookingSubmitting) return;

    if (userMessage.toLowerCase() === "show services") {
      setMessage("");
      showServices();
      return;
    }

    // Require service before any schedule request.
    if (!selectedServiceId || !selectedService) {
      setMessage("");

      addAIMessage({
        text: "Please choose a dental service first so I can calculate the correct appointment duration.",
        showServices: true
      });

      return;
    }

    const token = getToken();

    if (!token) {
      addAIMessage({
        text: "Your session has expired. Please log in again."
      });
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
      // Always send the selected service ID.
      const requestBody = {
        message: userMessage,
        service_id: Number(selectedServiceId)
      };

      const response = await fetch(`${API}/ai-book-assistant`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(requestBody)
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

          availableDates: Array.isArray(data.available_dates)
            ? data.available_dates
            : [],

          schedules:
            data.available_slots ||
            data.suggestions ||
            (data.slot ? [data.slot] : []),

          appointment: data.appointment || null,

          // Do not reset the selected service.
          showServices: false,

          selectedService: selectedService
        }
      ]);
    } catch (error) {
      addAIMessage({
        text:
          error.message ||
          "Unable to connect to DentalSmart server."
      });
    } finally {
      setLoading(false);
    }
  };

  // ========================================
  // SELECT AVAILABLE DATE
  // ========================================

  const selectDate = (date) => {
    if (loading || bookingSubmitting || !selectedServiceId) return;

    sendMessage(
      null,
      `Show schedules for ${date}`
    );
  };

  // ========================================
  // OPEN BOOKING CONFIRMATION
  // ========================================

  const openBookingConfirmation = (slot) => {
    if (!selectedServiceId || !selectedService) {
      addAIMessage({
        text: "Please choose a dental service before booking.",
        showServices: true
      });
      return;
    }

    setPendingBooking({
      dentist_name: slot.dentist_name,
      date: slot.date,
      time: slot.time,

      discount_percentage: Number(
        slot.discount_percentage || 0
      ),

      original_price: slot.original_price,
      discount_amount: slot.discount_amount,
      final_price: slot.final_price,

      message: `Book ${slot.dentist_name} on ${slot.date} at ${slot.time}`
    });
  };

  // ========================================
  // EDIT SERVICE IN BOOKING CONFIRMATION
  // ========================================

  const handleBookingServiceChange = (serviceId) => {
    if (bookingSubmitting || !pendingBooking) return;

    const newService = services.find(
      (service) =>
        String(service.service_id) === String(serviceId)
    );

    if (!newService) return;

    const originalPrice = Number(newService.price || 0);

    const discountPercentage = Number(
      pendingBooking.discount_percentage || 0
    );

    const discountAmount = Number(
      (
        originalPrice *
        (discountPercentage / 100)
      ).toFixed(2)
    );

    const finalPrice = Number(
      (originalPrice - discountAmount).toFixed(2)
    );

    setSelectedServiceId(String(newService.service_id));

    setPendingBooking((prev) => ({
      ...prev,
      original_price: originalPrice,
      discount_percentage: discountPercentage,
      discount_amount: discountAmount,
      final_price: finalPrice
    }));
  };

  // ========================================
  // CONFIRM BOOKING
  // ========================================

  const confirmBooking = async () => {
    if (
      !pendingBooking ||
      bookingSubmitting ||
      loading ||
      !selectedService
    ) {
      return;
    }

    const bookingMessage = pendingBooking.message;

    setBookingSubmitting(true);
    setPendingBooking(null);

    try {
      await sendMessage(null, bookingMessage);
    } finally {
      setBookingSubmitting(false);
    }
  };

  // ========================================
  // QUICK QUESTIONS
  // ========================================

  const quickQuestions = [
    "Show Schedule Today",
    "Show Schedule",
    "Show Services"
  ];

  // ========================================
  // DISCOUNT HELPERS
  // ========================================

  const hasDiscount = (item) => {
    return Number(item?.discount_percentage || 0) > 0;
  };

  const hasPriceDetails = (item) => {
    return (
      item?.original_price !== null &&
      item?.original_price !== undefined &&
      item?.discount_amount !== null &&
      item?.discount_amount !== undefined &&
      item?.final_price !== null &&
      item?.final_price !== undefined
    );
  };

  // ========================================
  // RENDER DISCOUNT
  // ========================================

  const renderDiscount = (item) => {
    if (!hasDiscount(item)) return null;

    if (!hasPriceDetails(item)) {
      return (
        <div
          style={{
            marginTop: "10px",
            padding: "12px",
            background: "#f0fdf4",
            border: "1px solid #bbf7d0",
            borderRadius: "8px"
          }}
        >
          <strong style={{ color: "#15803d" }}>
            🎉 Clinic Promotion: {Number(item.discount_percentage)}% OFF
          </strong>

          <p
            style={{
              margin: "6px 0 0",
              fontSize: "12px",
              color: "#166534"
            }}
          >
            Choose a dental service to see your discounted price.
          </p>
        </div>
      );
    }

    return (
      <div
        style={{
          marginTop: "10px",
          padding: "12px",
          background: "#f0fdf4",
          border: "1px solid #bbf7d0",
          borderRadius: "8px"
        }}
      >
        <strong style={{ color: "#15803d" }}>
          🎉 Clinic Promotion: {Number(item.discount_percentage)}% OFF
        </strong>

        <div style={{ marginTop: "8px", fontSize: "13px" }}>
          <p style={{ margin: "4px 0" }}>
            Original Price:{" "}
            <span style={{ textDecoration: "line-through" }}>
              {formatPrice(item.original_price)}
            </span>
          </p>

          <p style={{ margin: "4px 0", color: "#15803d" }}>
            Discount: -{formatPrice(item.discount_amount)}
          </p>

          <p
            style={{
              margin: "7px 0 0",
              fontWeight: 700,
              color: "#15803d",
              fontSize: "15px"
            }}
          >
            Final Price: {formatPrice(item.final_price)}
          </p>
        </div>
      </div>
    );
  };

  // ========================================
  // RENDER REGULAR PRICE
  // ========================================

  const renderRegularPrice = (item) => {
    if (!item || item.final_price == null) return null;

    return (
      <div
        style={{
          marginTop: "10px",
          padding: "10px",
          background: "#eff6ff",
          border: "1px solid #bfdbfe",
          borderRadius: "8px"
        }}
      >
        <span style={{ color: "#64748b", fontSize: "12px" }}>
          Regular Price
        </span>

        <p style={{ margin: "4px 0", fontWeight: 700 }}>
          {formatPrice(item.original_price)}
        </p>

        <span style={{ color: "#64748b", fontSize: "12px" }}>
          Final Price
        </span>

        <p
          style={{
            margin: "4px 0 0",
            fontWeight: 700,
            color: "#2563eb",
            fontSize: "15px"
          }}
        >
          {formatPrice(item.final_price)}
        </p>
      </div>
    );
  };

  // ========================================
  // RENDER SERVICE CARD
  // ========================================

  const renderServiceCard = (service) => {
    const isSelected =
      String(selectedServiceId) === String(service.service_id);

    return (
      <div
        key={service.service_id}
        className="dental-ai-schedule-item"
        style={{
          border: isSelected
            ? "2px solid #2563eb"
            : "1px solid #e2e8f0",
          background: isSelected ? "#eff6ff" : "#ffffff",
          borderRadius: "10px",
          marginBottom: "10px",
          padding: "13px",
          alignItems: "flex-start"
        }}
      >
        <div className="dental-ai-schedule-icon">
          🦷
        </div>

        <div className="dental-ai-schedule-info">
          <strong>{service.service_name}</strong>

          {service.description && (
            <span>{service.description}</span>
          )}

          <span>
            ⏱ Duration: {service.duration_minutes} minutes
          </span>

          <span
            style={{
              color: "#2563eb",
              fontWeight: 600
            }}
          >
            💰 Regular Price: {formatPrice(service.price)}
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
          disabled={loading || bookingSubmitting}
          onClick={() => selectService(service)}
        >
          {isSelected ? "Selected" : "Choose"}
        </button>
      </div>
    );
  };

  // ========================================
  // RENDER AVAILABLE DATE CARD
  // ========================================

  const renderDateCard = (dateItem, index) => {
    return (
      <div
        className="dental-ai-schedule-item"
        key={`${dateItem.date}-${index}`}
        style={{
          alignItems: "center",
          flexWrap: "wrap"
        }}
      >
        <div
          className="dental-ai-schedule-icon"
          style={{ fontSize: "22px" }}
        >
          📅
        </div>

        <div className="dental-ai-schedule-info">
          <strong>{dateItem.day}</strong>

          <span>
            {dateItem.formatted_date || dateItem.date}
          </span>

          <span className="dental-ai-available-label">
            <i></i>
            {dateItem.available_count} available time(s)
          </span>
        </div>

        <button
          type="button"
          className="dental-ai-book-slot-button"
          disabled={loading || bookingSubmitting}
          onClick={() => selectDate(dateItem.date)}
        >
          Select Date
        </button>
      </div>
    );
  };

  // ========================================
  // RENDER CHAT
  // ========================================

  return (
    <div className={`dental-ai-page ${isPopup ? "dental-ai-popup-page" : ""}`}>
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
                  {msg.sender === "ai" ? "DentalSmart AI" : "You"}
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

                    <div className="dental-ai-reply-card-header">
                      <div className="dental-ai-reply-icon">
                        ✦
                      </div>

                      <div>
                        <strong>DentalSmart Assistant</strong>
                        <span>Appointment Assistance</span>
                      </div>
                    </div>

                    {msg.text && (
                      <div className="dental-ai-reply-text">
                        {msg.text}
                      </div>
                    )}

                    {/* AVAILABLE DATES */}
                    {msg.availableDates?.length > 0 && (
                      <div
                        className="dental-ai-schedule-section"
                        style={{ marginTop: "15px" }}
                      >
                        <div className="dental-ai-schedule-heading">
                          <strong>Choose an Available Date</strong>
                          <span>
                            {msg.availableDates.length} date(s)
                          </span>
                        </div>

                        {msg.availableDates.map(renderDateCard)}
                      </div>
                    )}

                    {/* SHOW SERVICES */}
                    {msg.showServices && (
                      <div
                        className="dental-ai-schedule-section"
                        style={{ marginTop: "15px" }}
                      >
                        <div className="dental-ai-schedule-heading">
                          <strong>Choose a Dental Service</strong>
                          <span>{services.length} service(s)</span>
                        </div>

                        {servicesLoading && (
                          <p style={{ padding: "15px", color: "#64748b" }}>
                            Loading dental services...
                          </p>
                        )}

                        {!servicesLoading && serviceError && (
                          <p style={{ padding: "15px", color: "#dc2626" }}>
                            {serviceError}
                          </p>
                        )}

                        {!servicesLoading &&
                          !serviceError &&
                          services.map(renderServiceCard)}
                      </div>
                    )}

                    {/* SELECTED SERVICE INFORMATION */}
                    {msg.selectedService && (
                      <div
                        style={{
                          marginTop: "12px",
                          padding: "14px",
                          background: "#f0f9ff",
                          border: "1px solid #bae6fd",
                          borderRadius: "8px",
                          fontSize: "13px"
                        }}
                      >
                        <strong>Currently Selected Service</strong>

                        <p style={{ margin: "5px 0 0" }}>
                          {msg.selectedService.service_name}
                        </p>

                        <p style={{ margin: "4px 0 0" }}>
                          Duration: {msg.selectedService.duration_minutes} minutes
                        </p>

                        <p style={{ margin: "4px 0 12px", fontWeight: 600 }}>
                          Regular Price: {formatPrice(msg.selectedService.price)}
                        </p>

                        <button
                          type="button"
                          className="dental-ai-book-slot-button"
                          disabled={loading || bookingSubmitting}
                          onClick={() => sendMessage(null, "Show Schedule")}
                          style={{
                            width: "100%",
                            padding: "11px 16px",
                            border: "none",
                            borderRadius: "8px",
                            background: "#2563eb",
                            color: "#ffffff",
                            fontWeight: 600,
                            cursor: "pointer"
                          }}
                        >
                          Book This Service
                        </button>
                      </div>
                    )}

                    {/* AVAILABLE SCHEDULES AND TIMES */}
                    {msg.schedules?.length > 0 && (
                      <div className="dental-ai-schedule-section">
                        <div className="dental-ai-schedule-heading">
                          <strong>
                            {msg.schedules[0]?.type === "schedule"
                              ? "Available Dentist Schedules"
                              : "Available Appointment Times"}
                          </strong>

                          <span>{msg.schedules.length} result(s)</span>
                        </div>

                        {msg.schedules.map((slot, slotIndex) => {
                          const isSchedule = slot.type === "schedule";

                          return (
                            <div
                              className="dental-ai-schedule-item"
                              key={`${slot.schedule_id || slot.dentist_id || slot.time}-${slotIndex}`}
                              style={{
                                alignItems: "flex-start",
                                flexWrap: "wrap"
                              }}
                            >
                              <div className="dental-ai-schedule-icon">
                                🦷
                              </div>

                              <div className="dental-ai-schedule-info">
                                <strong>
                                  {slot.dentist_name || "Available Dentist"}
                                </strong>

                                <span>📅 {slot.date}</span>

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
                                    <span>⏰ {slot.time}</span>

                                    <span className="dental-ai-available-label">
                                      <i></i> Available
                                    </span>
                                  </>
                                )}

                                {hasDiscount(slot)
                                  ? renderDiscount(slot)
                                  : renderRegularPrice(slot)}
                              </div>

                              <button
                                type="button"
                                className="dental-ai-book-slot-button"
                                disabled={loading || bookingSubmitting}
                                onClick={() => {
                                  if (isSchedule) {
                                    sendMessage(
                                      null,
                                      `Show available times for ${slot.dentist_name} on ${slot.date}`
                                    );
                                  } else {
                                    openBookingConfirmation(slot);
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

                    {/* APPOINTMENT SUCCESS */}
                    {msg.appointment && (
                      <div className="dental-ai-booking-success">
                        <div className="dental-ai-success-heading">
                          <span>✓</span>
                          <strong>Appointment Submitted</strong>
                        </div>

                        <p>
                          Appointment ID: {msg.appointment.appointment_id}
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

                        {hasDiscount(msg.appointment)
                          ? renderDiscount(msg.appointment)
                          : renderRegularPrice(msg.appointment)}

                        <p>
                          Status: {msg.appointment.status?.toUpperCase()}
                        </p>

                        <button
                          type="button"
                          className="dental-ai-book-slot-button"
                          style={{ marginTop: "12px" }}
                          onClick={showServices}
                          disabled={loading || bookingSubmitting}
                        >
                          Book Another Appointment
                        </button>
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
                  <span>Checking dentist schedules and promotions...</span>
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
                disabled={loading || bookingSubmitting}
                onClick={() => {
                  if (question === "Show Services") {
                    showServices();
                  } else {
                    sendMessage(null, question);
                  }
                }}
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
              disabled={loading || servicesLoading || !selectedServiceId}
            />

            <button
              type="submit"
              disabled={
                loading ||
                bookingSubmitting ||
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
              ? `${selectedService.service_name} · ${selectedService.duration_minutes} minutes · ${formatPrice(selectedService.price)}`
              : "Select a dental service to continue"}
          </p>
        </form>

      </div>

      {/* BOOKING CONFIRMATION MODAL */}
      {pendingBooking && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15, 23, 42, 0.60)",
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            padding: "20px",
            zIndex: 9999
          }}
          onClick={(e) => {
            if (
              e.target === e.currentTarget &&
              !bookingSubmitting
            ) {
              setPendingBooking(null);
            }
          }}
        >
          <div
            style={{
              width: "100%",
              maxWidth: "440px",
              maxHeight: "90vh",
              overflowY: "auto",
              background: "#ffffff",
              borderRadius: "16px",
              padding: "25px",
              boxShadow: "0 20px 50px rgba(0,0,0,0.20)"
            }}
          >
            {/* MODAL HEADER */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "12px",
                marginBottom: "18px"
              }}
            >
              <div
                style={{
                  width: "45px",
                  height: "45px",
                  borderRadius: "50%",
                  background: "#eff6ff",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: "22px"
                }}
              >
                🦷
              </div>

              <div>
                <h3 style={{ margin: 0, color: "#1e293b" }}>
                  Confirm Your Appointment
                </h3>

                <span style={{ fontSize: "12px", color: "#64748b" }}>
                  Please review your booking details.
                </span>
              </div>
            </div>

            {/* BOOKING DETAILS */}
            <div
              style={{
                background: "#f8fafc",
                border: "1px solid #e2e8f0",
                borderRadius: "10px",
                padding: "15px",
                marginBottom: "18px"
              }}
            >
              <div style={{ marginBottom: "13px" }}>
                <span style={{ color: "#64748b", fontSize: "12px" }}>
                  Dentist
                </span>

                <p style={{ margin: "3px 0 0", fontWeight: 600 }}>
                  {pendingBooking.dentist_name}
                </p>
              </div>

              {/* EDITABLE SERVICE */}
              <div style={{ marginBottom: "13px" }}>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginBottom: "7px"
                  }}
                >
                  <span style={{ color: "#64748b", fontSize: "12px" }}>
                    Dental Service
                  </span>

                  <span
                    style={{
                      color: "#2563eb",
                      fontSize: "12px",
                      fontWeight: 600
                    }}
                  >
                    ✎ Edit Service
                  </span>
                </div>

                <select
                  value={selectedServiceId}
                  onChange={(e) =>
                    handleBookingServiceChange(e.target.value)
                  }
                  disabled={bookingSubmitting || servicesLoading}
                  style={{
                    width: "100%",
                    padding: "11px 12px",
                    border: "1px solid #bfdbfe",
                    borderRadius: "8px",
                    background: "#eff6ff",
                    color: "#1e293b",
                    fontSize: "13px",
                    fontWeight: 600,
                    outline: "none",
                    cursor: "pointer"
                  }}
                >
                  {services.map((service) => (
                    <option
                      key={service.service_id}
                      value={String(service.service_id)}
                    >
                      {service.service_name} - {service.duration_minutes} minutes
                    </option>
                  ))}
                </select>

                <p
                  style={{
                    margin: "6px 0 0",
                    fontSize: "12px",
                    color: "#64748b"
                  }}
                >
                  Changing the service may change the available appointment duration.
                </p>
              </div>

              <div style={{ marginBottom: "13px" }}>
                <span style={{ color: "#64748b", fontSize: "12px" }}>
                  Appointment Date
                </span>

                <p style={{ margin: "3px 0 0", fontWeight: 600 }}>
                  {pendingBooking.date}
                </p>
              </div>

              <div style={{ marginBottom: "13px" }}>
                <span style={{ color: "#64748b", fontSize: "12px" }}>
                  Appointment Time
                </span>

                <p style={{ margin: "3px 0 0", fontWeight: 600 }}>
                  {pendingBooking.time}
                </p>
              </div>

              <div style={{ marginBottom: "13px" }}>
                <span style={{ color: "#64748b", fontSize: "12px" }}>
                  Duration
                </span>

                <p style={{ margin: "3px 0 0", fontWeight: 600 }}>
                  {selectedService?.duration_minutes || 0} minutes
                </p>
              </div>

              {/* PRICE */}
              <div
                style={{
                  borderTop: "1px solid #e2e8f0",
                  paddingTop: "12px"
                }}
              >
                <span style={{ color: "#64748b", fontSize: "12px" }}>
                  Price
                </span>

                {Number(pendingBooking.discount_percentage) > 0 ? (
                  <>
                    <p
                      style={{
                        margin: "5px 0",
                        textDecoration: "line-through",
                        color: "#64748b",
                        fontSize: "13px"
                      }}
                    >
                      {formatPrice(pendingBooking.original_price)}
                    </p>

                    <p
                      style={{
                        margin: "3px 0",
                        color: "#15803d",
                        fontSize: "13px",
                        fontWeight: 600
                      }}
                    >
                      {pendingBooking.discount_percentage}% OFF
                    </p>

                    <p
                      style={{
                        margin: "5px 0 0",
                        color: "#15803d",
                        fontWeight: 700,
                        fontSize: "19px"
                      }}
                    >
                      {formatPrice(pendingBooking.final_price)}
                    </p>

                    <p
                      style={{
                        margin: "5px 0 0",
                        fontSize: "12px",
                        color: "#15803d"
                      }}
                    >
                      You save {formatPrice(pendingBooking.discount_amount)}
                    </p>
                  </>
                ) : (
                  <p
                    style={{
                      margin: "5px 0 0",
                      fontWeight: 700,
                      fontSize: "19px",
                      color: "#2563eb"
                    }}
                  >
                    {formatPrice(selectedService?.price)}
                  </p>
                )}
              </div>
            </div>

            <p
              style={{
                fontSize: "12px",
                color: "#64748b",
                lineHeight: 1.5,
                marginBottom: "18px"
              }}
            >
              Are you sure you want to book this appointment?
              Please make sure all the details are correct before confirming.
            </p>

            {/* MODAL BUTTONS */}
            <div
              style={{
                display: "flex",
                gap: "10px"
              }}
            >
              <button
                type="button"
                disabled={bookingSubmitting}
                onClick={() => setPendingBooking(null)}
                style={{
                  flex: 1,
                  padding: "12px",
                  borderRadius: "8px",
                  border: "1px solid #cbd5e1",
                  background: "#ffffff",
                  color: "#475569",
                  fontWeight: 600,
                  cursor: "pointer"
                }}
              >
                Cancel
              </button>

              <button
                type="button"
                disabled={
                  bookingSubmitting ||
                  loading ||
                  !selectedService
                }
                onClick={confirmBooking}
                style={{
                  flex: 1,
                  padding: "12px",
                  border: "none",
                  borderRadius: "8px",
                  background: bookingSubmitting ? "#93c5fd" : "#2563eb",
                  color: "#ffffff",
                  fontWeight: 600,
                  cursor: bookingSubmitting ? "not-allowed" : "pointer"
                }}
              >
                {bookingSubmitting ? "Confirming..." : "Confirm Booking"}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

export default AIAssistance;
