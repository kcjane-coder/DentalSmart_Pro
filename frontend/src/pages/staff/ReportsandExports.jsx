import { useState } from "react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import * as XLSX from "xlsx";
import "../../App.css";

const API_URL = "http://127.0.0.1:8000";

function ReportsandExports() {
  const [reportType, setReportType] = useState("appointments");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [status, setStatus] = useState("all");
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(false);
  const [generated, setGenerated] = useState(false);

  
async function generateReport() {
  setLoading(true);
  setGenerated(false);
  setReports([]);

  try {
    const token = sessionStorage.getItem("auth_token");

    const params = new URLSearchParams({
      type: reportType,
      start_date: startDate,
      end_date: endDate,
      status,
    });

    const response = await fetch(
      `${API_URL}/api/staff/reports?${params}`,
      {
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${token}`,
        },
      }
    );

    const result = await response.json();

    console.log("REPORT API RESPONSE:", result);
    console.log("HTTP STATUS:", response.status);

    if (!response.ok) {
      throw new Error(
        result.message || JSON.stringify(result)
      );
    }

    setReports(result.reports || []);
    setGenerated(true);

  } catch (error) {
    console.error("REPORT ERROR:", error);
    alert(error.message);
  } finally {
    setLoading(false);
  }
}

  function exportPDF() {
    const doc = new jsPDF();

    doc.setFontSize(18);
    doc.text("DentalSmart Clinic Report", 14, 20);

    doc.setFontSize(11);
    doc.text(`Report Type: ${reportType}`, 14, 30);
    doc.text(`Date: ${startDate || "All"} to ${endDate || "All"}`, 14, 37);

    const columns = Object.keys(reports[0] || {});

    autoTable(doc, {
      startY: 45,
      head: [columns],
      body: reports.map((row) =>
        columns.map((column) => row[column] ?? "")
      ),
    });

    doc.save(`DentalSmart-${reportType}-Report.pdf`);
  }

  function exportExcel() {
    const worksheet = XLSX.utils.json_to_sheet(reports);
    const workbook = XLSX.utils.book_new();

    XLSX.utils.book_append_sheet(
      workbook,
      worksheet,
      "Clinic Report"
    );

    XLSX.writeFile(
      workbook,
      `DentalSmart-${reportType}-Report.xlsx`
    );
  }

  return (
    <div className="staff-reports-page">

      <div className="staff-reports-header">
        <div>
          <h1>Reports & Export</h1>
          <p>Generate, review, and export clinic reports.</p>
        </div>
      </div>

      <div className="staff-report-card">

        <h3>Generate Report</h3>
        <p className="staff-report-description">
          Select the report type and date range.
        </p>

        <div className="staff-report-filters">

          <div className="staff-report-field">
            <label>Report Type</label>
            <select
              value={reportType}
              onChange={(e) => setReportType(e.target.value)}
            >
              <option value="appointments">Appointments Report</option>
              <option value="patients">Patients Report</option>
              <option value="dentists">Dentists Report</option>
            </select>
          </div>

          <div className="staff-report-field">
            <label>Start Date</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </div>

          <div className="staff-report-field">
            <label>End Date</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </div>

          <div className="staff-report-field">
            <label>Status</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              <option value="all">All Statuses</option>
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>

        </div>

        <button
          className="staff-generate-report"
          onClick={generateReport}
          disabled={loading}
        >
          <span>⌕</span>
          {loading ? "Generating..." : "Generate Report"}
        </button>

      </div>

      <div className="staff-report-card">

        <div className="staff-report-results-header">
          <div>
            <h3>Report Results</h3>
            <p className="staff-report-description">
              {generated
                ? `${reports.length} records found`
                : "Generate a report to display records."}
            </p>
          </div>

          <div className="staff-report-export-buttons">
            <button
              className="staff-export-pdf"
              onClick={exportPDF}
              disabled={!generated || reports.length === 0}
            >
              <span>PDF</span>
              Export PDF
            </button>

            <button
              className="staff-export-excel"
              onClick={exportExcel}
              disabled={!generated || reports.length === 0}
            >
              <span>XLS</span>
              Export Excel
            </button>
          </div>
        </div>

        <div className="staff-report-table-wrapper">
          <table className="staff-report-table">
            <thead>
              <tr>
                {Object.keys(reports[0] || {}).map((column) => (
                  <th key={column}>
                    {column.replaceAll("_", " ")}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody>
              {reports.map((row, index) => (
                <tr key={row.id || row.appointment_id || index}>
                  {Object.keys(reports[0] || {}).map((column) => (
                    <td key={column}>
                      {row[column] ?? "-"}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>

          {generated && reports.length === 0 && (
            <div className="staff-report-empty">
              No records found for the selected filters.
            </div>
          )}
        </div>

      </div>

    </div>
  );
}

export default ReportsandExports;
