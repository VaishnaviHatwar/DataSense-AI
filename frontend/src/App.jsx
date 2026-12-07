
import { useState } from "react";

import {
  Database,
  Upload,
  FileSpreadsheet,
  CheckCircle,
  AlertTriangle,
  Copy,
  Activity,
  BarChart3,
  LoaderCircle,
  X,
  History,
  Clock,
  Eye,
  ArrowLeft,
  RefreshCw,
} from "lucide-react";

import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";

import "./App.css";

const API_BASE = "http://127.0.0.1:8000";
const API_URL = `${API_BASE}/analyze`;
const HISTORY_URL = `${API_BASE}/history`;

const getValue = (object, keys, fallback = 0) => {
  for (const key of keys) {
    if (object?.[key] !== undefined && object[key] !== null) {
      return object[key];
    }
  }
  return fallback;
};

function App() {
  const [file, setFile] = useState(null);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // History states
  const [activePage, setActivePage] = useState("dashboard");
  const [historyRecords, setHistoryRecords] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const [selectedHistory, setSelectedHistory] = useState(null);

  const handleFileChange = (event) => {
    const selectedFile = event.target.files?.[0];

    if (!selectedFile) return;

    if (!selectedFile.name.toLowerCase().endsWith(".csv")) {
      setError("Please upload a CSV file.");
      return;
    }

    setFile(selectedFile);
    setData(null);
    setError("");
  };

  const analyzeFile = async () => {
    if (!file) {
      setError("Please select a CSV file first.");
      return;
    }

    setLoading(true);
    setError("");
    setData(null);

    const formData = new FormData();
    formData.append("file", file);

    try {
      const response = await fetch(API_URL, {
        method: "POST",
        body: formData,
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          typeof result.detail === "string"
            ? result.detail
            : "Dataset analysis failed."
        );
      }

      setData(result);
      setActivePage("dashboard");
    } catch (err) {
      setError(
        err.message === "Failed to fetch"
          ? "Cannot connect to the backend. Make sure FastAPI is running."
          : err.message
      );
    } finally {
      setLoading(false);
    }
  };

  // Fetch previously saved analyses
  const fetchHistory = async () => {
    setHistoryLoading(true);
    setHistoryError("");
    setSelectedHistory(null);

    try {
      const response = await fetch(HISTORY_URL);
      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.detail || "Unable to retrieve analysis history."
        );
      }

      setHistoryRecords(Array.isArray(result) ? result : []);
    } catch (err) {
      setHistoryError(
        err.message === "Failed to fetch"
          ? "Cannot connect to the backend. Make sure FastAPI is running."
          : err.message
      );
    } finally {
      setHistoryLoading(false);
    }
  };

  const openHistory = () => {
    setActivePage("history");
    fetchHistory();
  };

  const formatDate = (dateValue) => {
    if (!dateValue) return "Date unavailable";

    const date = new Date(dateValue);

    if (Number.isNaN(date.getTime())) {
      return "Date unavailable";
    }

    return date.toLocaleString();
  };

  // Extract dashboard analysis values
  const quality = data?.data_quality ?? data ?? {};
  const overview = data?.dataset_overview ?? data ?? {};

  const totalRows = getValue(
    overview,
    ["total_rows", "rows", "row_count"],
    0
  );

  const totalColumns = getValue(
    overview,
    ["total_columns", "columns", "column_count"],
    0
  );

  const qualityScore = getValue(
    quality,
    ["quality_score", "data_quality_score"],
    0
  );

  const rawProfiles = data?.column_profiles ?? [];

  const profileEntries = Array.isArray(rawProfiles)
    ? rawProfiles.map((profile, index) => [
        getValue(
          profile,
          ["column_name", "name", "column"],
          `Column ${index + 1}`
        ),
        profile,
      ])
    : Object.entries(rawProfiles);

  const columnProfiles = profileEntries.map(([name, profile]) => ({
    name: String(name),
    missing: getValue(
      profile,
      ["missing_values", "missing_count", "missing"],
      0
    ),
    unique: getValue(
      profile,
      ["unique_values", "unique_count", "unique"],
      0
    ),
    type: getValue(
      profile,
      ["data_type", "dtype", "type"],
      "—"
    ),
  }));

  const metrics = [
    {
      label: "Missing Values",
      value: getValue(
        quality,
        ["missing_values", "total_missing_values"],
        0
      ),
      icon: AlertTriangle,
      color: "orange",
    },
    {
      label: "Duplicate Rows",
      value: getValue(
        quality,
        ["duplicate_rows", "duplicates"],
        0
      ),
      icon: Copy,
      color: "purple",
    },
    {
      label: "Anomalies",
      value: getValue(
        quality,
        ["anomalies_detected", "anomalies", "anomaly_count"],
        0
      ),
      icon: Activity,
      color: "blue",
    },
  ];

  // Reusable analysis details for a selected history record
  const renderHistoryDetails = (record) => {
    const recordQuality = record.data_quality ?? {};
    const recordOverview = record.dataset_overview ?? {};
    const profiles = record.column_profiles ?? [];

    return (
      <section className="analysis-card">
        <div className="card-heading">
          <div>
            <h3>{record.filename}</h3>
            <p>Previously saved dataset analysis</p>
          </div>
          <FileSpreadsheet size={22} />
        </div>

        <div className="overview-grid">
          <div className="result-card score-card">
            <div className="result-card-top">
              <span>Data Quality Score</span>
              <CheckCircle size={19} />
            </div>
            <div className="score-number">
              {recordQuality.quality_score ?? 0}
              <small>/100</small>
            </div>
          </div>

          <div className="result-card">
            <div className="result-card-top">
              <span>Total Rows</span>
              <Database size={19} />
            </div>
            <div className="metric-number">
              {recordOverview.total_rows ?? 0}
            </div>
          </div>

          <div className="result-card">
            <div className="result-card-top">
              <span>Total Columns</span>
              <BarChart3 size={19} />
            </div>
            <div className="metric-number">
              {recordOverview.total_columns ?? 0}
            </div>
          </div>
        </div>

        <section className="metrics-grid">
          {[
            {
              label: "Missing Values",
              value: recordQuality.missing_values ?? 0,
            },
            {
              label: "Duplicate Rows",
              value: recordQuality.duplicate_rows ?? 0,
            },
            {
              label: "Anomalies",
              value: recordQuality.anomalies_detected ?? 0,
            },
          ].map((item) => (
            <div className="result-card small-card" key={item.label}>
              <div>
                <p>{item.label}</p>
                <h3>{item.value}</h3>
              </div>
            </div>
          ))}
        </section>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Column</th>
                <th>Data Type</th>
                <th>Missing Values</th>
                <th>Unique Values</th>
              </tr>
            </thead>
            <tbody>
              {profiles.map((column, index) => (
                <tr key={`${column.column_name}-${index}`}>
                  <td>
                    <strong>{column.column_name}</strong>
                  </td>
                  <td>{column.data_type}</td>
                  <td>{column.missing_values}</td>
                  <td>{column.unique_values}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <p style={{ marginTop: "18px", color: "#777" }}>
          Analysis date: {formatDate(record.created_at)}
        </p>
      </section>
    );
  };

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">
            <Database size={23} />
          </div>
          <div>
            <h2>
              DataSense <span>AI</span>
            </h2>
            <p>DATA QUALITY PLATFORM</p>
          </div>
        </div>

        <div className="nav-label">WORKSPACE</div>

        <button
          className={`nav-item ${
            activePage === "dashboard" ? "active" : ""
          }`}
          onClick={() => setActivePage("dashboard")}
        >
          <BarChart3 size={18} /> Dashboard
        </button>

        <button
          className={`nav-item ${
            activePage === "history" ? "active" : ""
          }`}
          onClick={openHistory}
        >
          <History size={18} /> Analysis History
        </button>

        <div className="nav-label second-label">OVERVIEW</div>

        <div className="sidebar-note">
          <Activity size={18} />
          <p>
            Monitor, validate and understand your dataset quality.
          </p>
        </div>

        <div className="sidebar-footer">
          <div className="status-dot" />
          Backend API
          <span>API configured</span>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div>
            <p className="breadcrumb">
              Workspace /{" "}
              {activePage === "history" ? "Analysis History" : "Dashboard"}
            </p>
            <h1>
              {activePage === "history"
                ? "Analysis History"
                : "Data Quality Dashboard"}
            </h1>
          </div>

          <div className="topbar-right">
            <span className="live-dot" /> Analysis workspace
          </div>
        </header>

        {activePage === "dashboard" && (
          <>
            <section className="welcome-section">
              <div>
                <p className="eyebrow">DATA INTELLIGENCE</p>
                <h2>
                  Understand your data.{" "}
                  <span>Improve its quality.</span>
                </h2>
                <p className="welcome-text">
                  Upload a dataset to identify quality issues, detect
                  anomalies and get a clear picture of your data.
                </p>
              </div>
            </section>

            <section className="upload-card">
              <div className="section-heading">
                <div className="heading-icon">
                  <Upload size={19} />
                </div>
                <div>
                  <h3>Upload your dataset</h3>
                  <p>
                    Start by selecting a CSV file for quality analysis.
                  </p>
                </div>
              </div>

              <label className="drop-zone">
                <input
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleFileChange}
                />

                <div className="upload-icon">
                  <FileSpreadsheet size={28} />
                </div>
                <h3>Choose a CSV file</h3>
                <p>Click here to browse files from your computer</p>
                <span className="file-format">CSV FILES ONLY</span>
              </label>

              {file && (
                <div className="selected-file">
                  <FileSpreadsheet size={19} />
                  <div>
                    <strong>{file.name}</strong>
                    <small>{(file.size / 1024).toFixed(1)} KB</small>
                  </div>
                  <button
                    className="remove-file"
                    onClick={() => {
                      setFile(null);
                      setData(null);
                      setError("");
                    }}
                    aria-label="Remove file"
                  >
                    <X size={18} />
                  </button>
                </div>
              )}

              <button
                className="analyze-button"
                onClick={analyzeFile}
                disabled={!file || loading}
              >
                {loading ? (
                  <>
                    <LoaderCircle className="spin" size={18} />
                    Analysing dataset...
                  </>
                ) : (
                  <>
                    <Activity size={18} />
                    Analyse Dataset
                  </>
                )}
              </button>

              {error && (
                <div className="error-message">{error}</div>
              )}
            </section>

            {data && (
              <>
                <div className="results-heading">
                  <div>
                    <p className="eyebrow">ANALYSIS RESULTS</p>
                    <h2>Dataset overview</h2>
                  </div>
                  <span className="success-label">
                    <CheckCircle size={16} /> Analysis complete
                  </span>
                </div>

                <section className="overview-grid">
                  <div className="result-card score-card">
                    <div className="result-card-top">
                      <span>Data Quality Score</span>
                      <div className="metric-icon green">
                        <CheckCircle size={19} />
                      </div>
                    </div>
                    <div className="score-number">
                      {qualityScore}
                      <small>/100</small>
                    </div>
                    <div className="score-track">
                      <div
                        style={{
                          width: `${Math.min(
                            100,
                            Math.max(0, Number(qualityScore) || 0)
                          )}%`,
                        }}
                      />
                    </div>
                    <p>Overall dataset quality</p>
                  </div>

                  <div className="result-card">
                    <div className="result-card-top">
                      <span>Total Rows</span>
                      <div className="metric-icon blue">
                        <Database size={19} />
                      </div>
                    </div>
                    <div className="metric-number">{totalRows}</div>
                    <p>Records in your dataset</p>
                  </div>

                  <div className="result-card">
                    <div className="result-card-top">
                      <span>Total Columns</span>
                      <div className="metric-icon purple">
                        <BarChart3 size={19} />
                      </div>
                    </div>
                    <div className="metric-number">{totalColumns}</div>
                    <p>Features in your dataset</p>
                  </div>
                </section>

                <section className="metrics-grid">
                  {metrics.map((metric) => {
                    const Icon = metric.icon;

                    return (
                      <div
                        className="result-card small-card"
                        key={metric.label}
                      >
                        <div className={`metric-icon ${metric.color}`}>
                          <Icon size={19} />
                        </div>
                        <div>
                          <p>{metric.label}</p>
                          <h3>{metric.value}</h3>
                        </div>
                      </div>
                    );
                  })}
                </section>

                <section className="analysis-card">
                  <div className="card-heading">
                    <div>
                      <h3>Column-wise analysis</h3>
                      <p>Missing values detected in each column</p>
                    </div>
                    <BarChart3 size={20} />
                  </div>

                  {columnProfiles.length > 0 ? (
                    <>
                      <div className="chart-area">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={columnProfiles}>
                            <CartesianGrid
                              strokeDasharray="3 3"
                              vertical={false}
                            />
                            <XAxis dataKey="name" />
                            <YAxis allowDecimals={false} />
                            <Tooltip />
                            <Bar
                              dataKey="missing"
                              fill="#6d7cf5"
                              radius={[5, 5, 0, 0]}
                            />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>

                      <div className="table-wrap">
                        <table>
                          <thead>
                            <tr>
                              <th>Column</th>
                              <th>Data Type</th>
                              <th>Missing Values</th>
                              <th>Unique Values</th>
                            </tr>
                          </thead>
                          <tbody>
                            {columnProfiles.map((column, index) => (
                              <tr key={`${column.name}-${index}`}>
                                <td>
                                  <strong>{column.name}</strong>
                                </td>
                                <td>{column.type}</td>
                                <td>{column.missing}</td>
                                <td>{column.unique}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  ) : (
                    <p className="empty-note">
                      Column profile details were not returned by the API.
                    </p>
                  )}
                </section>
              </>
            )}

            {!data && (
              <div className="empty-state">
                <div className="empty-icon">
                  <BarChart3 size={24} />
                </div>
                <h3>Your analysis will appear here</h3>
                <p>
                  Upload a CSV dataset and click Analyse Dataset to see
                  your results.
                </p>
              </div>
            )}
          </>
        )}

        {activePage === "history" && (
          <section style={{ marginTop: "28px" }}>
            {selectedHistory ? (
              <>
                <button
                  onClick={() => setSelectedHistory(null)}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                    padding: "10px 16px",
                    marginBottom: "20px",
                    border: "1px solid #ddd",
                    borderRadius: "8px",
                    background: "#fff",
                    cursor: "pointer",
                  }}
                >
                  <ArrowLeft size={17} />
                  Back to History
                </button>

                {renderHistoryDetails(selectedHistory)}
              </>
            ) : (
              <>
                <div className="results-heading">
                  <div>
                    <p className="eyebrow">SAVED DATASETS</p>
                    <h2>Previous Analyses</h2>
                    <p>
                      View and access your previously analysed datasets.
                    </p>
                  </div>

                  <button
                    onClick={fetchHistory}
                    disabled={historyLoading}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "8px",
                      padding: "10px 16px",
                      border: "1px solid #ddd",
                      borderRadius: "8px",
                      background: "#fff",
                      cursor: "pointer",
                    }}
                  >
                    <RefreshCw size={16} />
                    Refresh
                  </button>
                </div>

                {historyLoading && (
                  <div className="empty-state">
                    <LoaderCircle className="spin" size={28} />
                    <h3>Loading analysis history...</h3>
                  </div>
                )}

                {historyError && (
                  <div className="error-message">
                    {historyError}
                  </div>
                )}

                {!historyLoading &&
                  !historyError &&
                  historyRecords.length === 0 && (
                    <div className="empty-state">
                      <div className="empty-icon">
                        <History size={24} />
                      </div>
                      <h3>No analysis history found</h3>
                      <p>
                        Your saved dataset analyses will appear here after
                        you upload and analyse a CSV file.
                      </p>
                    </div>
                  )}

                {!historyLoading && historyRecords.length > 0 && (
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns:
                        "repeat(auto-fit, minmax(260px, 1fr))",
                      gap: "18px",
                    }}
                  >
                    {historyRecords.map((record) => (
                      <div
                        className="result-card"
                        key={record.analysis_id}
                        style={{ padding: "22px" }}
                      >
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "12px",
                            marginBottom: "16px",
                          }}
                        >
                          <div className="metric-icon blue">
                            <FileSpreadsheet size={20} />
                          </div>
                          <div style={{ minWidth: 0 }}>
                            <h3
                              style={{
                                margin: 0,
                                overflowWrap: "anywhere",
                              }}
                            >
                              {record.filename}
                            </h3>
                            <small>
                              Analysis ID: #{record.analysis_id}
                            </small>
                          </div>
                        </div>

                        <div style={{ marginBottom: "12px" }}>
                          <p style={{ margin: "5px 0" }}>
                            <strong>Quality Score:</strong>{" "}
                            {record.data_quality?.quality_score ?? 0}/100
                          </p>
                          <p style={{ margin: "5px 0" }}>
                            <strong>Rows:</strong>{" "}
                            {record.dataset_overview?.total_rows ?? 0}
                          </p>
                          <p style={{ margin: "5px 0" }}>
                            <strong>Columns:</strong>{" "}
                            {record.dataset_overview?.total_columns ?? 0}
                          </p>
                        </div>

                        <p
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "7px",
                            color: "#777",
                            fontSize: "13px",
                          }}
                        >
                          <Clock size={15} />
                          {formatDate(record.created_at)}
                        </p>

                        <button
                          onClick={() => setSelectedHistory(record)}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            gap: "8px",
                            width: "100%",
                            padding: "11px",
                            marginTop: "12px",
                            border: "none",
                            borderRadius: "8px",
                            background: "#5368e8",
                            color: "#fff",
                            cursor: "pointer",
                            fontWeight: 600,
                          }}
                        >
                          <Eye size={17} />
                          View Details
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </section>
        )}

        <footer className="page-footer">
          DataSense AI · AI-Powered Data Quality Monitoring Platform
        </footer>
      </main>
    </div>
  );
}

export default App;
