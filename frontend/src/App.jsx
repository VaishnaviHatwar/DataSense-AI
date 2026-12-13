import { useEffect, useState } from "react";
import {
  Database, Upload, FileSpreadsheet, CheckCircle, AlertTriangle,
  Copy, Activity, BarChart3, LoaderCircle, X, History, Clock,
  Eye, ArrowLeft, RefreshCw, FileText, Download, TableProperties,
  Lightbulb, Sparkles, LogIn, UserPlus, LogOut, Mail, Lock, User
} from "lucide-react";

import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid
} from "recharts";

import "./App.css";

const API_BASE = import.meta.env.VITE_API_BASE || "http://127.0.0.1:8000";

const getValue = (object, keys, fallback = 0) => {
  for (const key of keys) {
    if (object?.[key] !== undefined && object[key] !== null) {
      return object[key];
    }
  }
  return fallback;
};

function AIFormattedResponse({ content }) {
  const lines = String(content || "")
    .replace(/\\\*/g, "*")
    .replace(/\\`/g, "`")
    .replace(/\r\n/g, "\n")
    .split("\n");

  const blocks = [];
  let paragraph = [];
  let list = [];

  const inline = (value, prefix) => {
    const parts = value.split(/(\*\*.*?\*\*|`.*?`|\*.*?\*)/g);
    return parts.map((part, i) => {
      if (part.startsWith("**") && part.endsWith("**"))
        return <strong key={`${prefix}-${i}`}>{part.slice(2, -2)}</strong>;
      if (part.startsWith("`") && part.endsWith("`"))
        return <code key={`${prefix}-${i}`}>{part.slice(1, -1)}</code>;
      if (part.startsWith("*") && part.endsWith("*"))
        return <em key={`${prefix}-${i}`}>{part.slice(1, -1)}</em>;
      return part;
    });
  };

  const flushParagraph = () => {
    if (!paragraph.length) return;
    blocks.push(
      <p key={`p-${blocks.length}`}>
        {inline(paragraph.join(" "), `p-${blocks.length}`)}
      </p>
    );
    paragraph = [];
  };

  const flushList = () => {
    if (!list.length) return;
    blocks.push(
      <ul key={`ul-${blocks.length}`}>
        {list.map((item, i) => (
          <li key={i}>{inline(item, `li-${i}`)}</li>
        ))}
      </ul>
    );
    list = [];
  };

  lines.forEach((raw) => {
    const line = raw.trim();

    if (!line || /^(-{3,}|\*{3,}|_{3,})$/.test(line)) {
      flushParagraph();
      flushList();
      return;
    }

    const heading = line.match(/^#{1,3}\s+(.+)/);
    if (heading) {
      flushParagraph();
      flushList();
      blocks.push(
        <h4 key={`h-${blocks.length}`}>
          {inline(heading[1], `h-${blocks.length}`)}
        </h4>
      );
      return;
    }

    const bullet = line.match(/^(?:[-*•]|\d+[.)])\s+(.+)/);
    if (bullet) {
      flushParagraph();
      list.push(bullet[1]);
      return;
    }

    flushList();
    paragraph.push(line);
  });

  flushParagraph();
  flushList();

  return <div className="ai-formatted">{blocks}</div>;
}

function App() {
  const [token, setToken] = useState(
    () => sessionStorage.getItem("datasense_token") || ""
  );
  const [user, setUser] = useState(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [authMode, setAuthMode] = useState("login");
  const [authForm, setAuthForm] = useState({
    name: "",
    email: "",
    password: ""
  });
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState("");
  const [authMessage, setAuthMessage] = useState("");

  const [file, setFile] = useState(null);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [activePage, setActivePage] = useState("dashboard");
  const [historyRecords, setHistoryRecords] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const [selectedHistory, setSelectedHistory] = useState(null);

  const [aiRecommendations, setAiRecommendations] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState("");

  // Common API helper: automatically attaches the logged-in user's token.
  const apiFetch = async (path, options = {}, authToken = token) => {
    const headers = {
      ...(options.headers || {})
    };

    if (authToken) {
      headers.Authorization = `Bearer ${authToken}`;
    }

    if (
      options.body &&
      !(options.body instanceof FormData) &&
      !headers["Content-Type"]
    ) {
      headers["Content-Type"] = "application/json";
    }

    const response = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers
    });

    let result = {};
    try {
      result = await response.json();
    } catch {
      result = {};
    }

    if (response.status === 401 && authToken) {
      sessionStorage.removeItem("datasense_token");
      setToken("");
      setUser(null);
      throw new Error("Your session has expired. Please log in again.");
    }

    if (!response.ok) {
      throw new Error(
        typeof result.detail === "string"
          ? result.detail
          : result.detail?.[0]?.msg || "Something went wrong."
      );
    }

    return result;
  };

  // Verify an existing session when the application opens.
  useEffect(() => {
    let active = true;

    const verifySession = async () => {
      if (!token) {
        setAuthChecking(false);
        return;
      }

      try {
        const profile = await apiFetch("/me", {}, token);
        if (active) setUser(profile);
      } catch {
        if (active) {
          sessionStorage.removeItem("datasense_token");
          setToken("");
          setUser(null);
        }
      } finally {
        if (active) setAuthChecking(false);
      }
    };

    verifySession();

    return () => {
      active = false;
    };
  }, []);

  const handleAuthChange = (event) => {
    const { name, value } = event.target;
    setAuthForm((previous) => ({ ...previous, [name]: value }));
  };

  const handleAuthSubmit = async (event) => {
    event.preventDefault();
    setAuthLoading(true);
    setAuthError("");
    setAuthMessage("");

    try {
      if (authMode === "register") {
        await apiFetch(
          "/register",
          {
            method: "POST",
            body: JSON.stringify({
              name: authForm.name.trim(),
              email: authForm.email.trim(),
              password: authForm.password
            })
          },
          ""
        );

        setAuthMessage("Account created successfully. Logging you in...");
      }

      const loginResult = await apiFetch(
        "/login",
        {
          method: "POST",
          body: JSON.stringify({
            email: authForm.email.trim(),
            password: authForm.password
          })
        },
        ""
      );

      const newToken = loginResult.access_token;

      if (!newToken) {
        throw new Error("Login succeeded but no access token was returned.");
      }

      sessionStorage.setItem("datasense_token", newToken);
      setToken(newToken);

      const profile = await apiFetch("/me", {}, newToken);
      setUser(profile);
      setAuthForm({ name: "", email: "", password: "" });
      setAuthError("");
      setAuthMessage("");
    } catch (err) {
      setAuthError(err.message || "Authentication failed.");
    } finally {
      setAuthLoading(false);
    }
  };

  const logout = () => {
    sessionStorage.removeItem("datasense_token");
    setToken("");
    setUser(null);
    setFile(null);
    setData(null);
    setHistoryRecords([]);
    setSelectedHistory(null);
    setAiRecommendations("");
    setActivePage("dashboard");
    setAuthMode("login");
    setAuthMessage("You have been logged out.");
  };

  // Select a CSV file.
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
    setAiRecommendations("");
  };

  // Analyse a dataset.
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
      const result = await apiFetch("/analyze", {
        method: "POST",
        body: formData
      });

      setData(result);
      setAiRecommendations("");
      setAiError("");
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

  // Generate Gemini recommendations.
  const generateAIRecommendations = async () => {
    if (!data?.analysis_id) {
      setAiError("Analysis ID is missing. Please analyse the dataset again.");
      return;
    }

    setAiLoading(true);
    setAiError("");
    setAiRecommendations("");

    try {
      const result = await apiFetch(
        `/ai-recommendations/${data.analysis_id}`
      );
      setAiRecommendations(
        result.ai_recommendations || "No AI recommendations were returned."
      );
    } catch (err) {
      setAiError(err.message);
    } finally {
      setAiLoading(false);
    }
  };

  // Retrieve the current user's analysis history.
  const fetchHistory = async () => {
    setHistoryLoading(true);
    setHistoryError("");
    setSelectedHistory(null);

    try {
      const result = await apiFetch("/history");
      setHistoryRecords(Array.isArray(result) ? result : []);
    } catch (err) {
      setHistoryError(err.message);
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
    return Number.isNaN(date.getTime())
      ? "Date unavailable"
      : date.toLocaleString();
  };

  // Dataset values.
  const quality = data?.data_quality ?? data ?? {};
  const overview = data?.dataset_overview ?? data ?? {};

  const totalRows = getValue(
    overview, ["total_rows", "rows", "row_count"], 0
  );

  const totalColumns = getValue(
    overview, ["total_columns", "columns", "column_count"], 0
  );

  const qualityScore = getValue(
    quality, ["quality_score", "data_quality_score"], 0
  );

  const rawProfiles = data?.column_profiles ?? [];

  const profileEntries = Array.isArray(rawProfiles)
    ? rawProfiles.map((profile, index) => [
        getValue(profile, ["column_name", "name", "column"], `Column ${index + 1}`),
        profile
      ])
    : Object.entries(rawProfiles);

  const columnProfiles = profileEntries.map(([name, profile]) => ({
    name: String(name),
    missing: getValue(profile, ["missing_values", "missing_count", "missing"], 0),
    unique: getValue(profile, ["unique_values", "unique_count", "unique"], 0),
    type: getValue(profile, ["data_type", "dtype", "type"], "—")
  }));

  const metrics = [
    {
      label: "Missing Values",
      value: getValue(quality, ["missing_values", "total_missing_values"], 0),
      icon: AlertTriangle,
      color: "orange"
    },
    {
      label: "Duplicate Rows",
      value: getValue(quality, ["duplicate_rows", "duplicates"], 0),
      icon: Copy,
      color: "purple"
    },
    {
      label: "Anomalies",
      value: getValue(quality, ["anomalies_detected", "anomalies", "anomaly_count"], 0),
      icon: Activity,
      color: "blue"
    }
  ];

  const recommendations = (() => {
    if (!data) return [];

    const missing = Number(metrics[0].value || 0);
    const duplicates = Number(metrics[1].value || 0);
    const anomalies = Number(metrics[2].value || 0);
    const items = [];

    if (missing > 0) {
      items.push({
        title: "Handle Missing Values",
        description: `${missing} missing value(s) were found. Review affected columns and decide whether to fill, remove or retain these values.`,
        priority: "High"
      });
    }

    if (duplicates > 0) {
      items.push({
        title: "Review Duplicate Records",
        description: `${duplicates} duplicate row(s) were detected. Check whether they represent repeated records before removing them.`,
        priority: "Medium"
      });
    }

    if (anomalies > 0) {
      items.push({
        title: "Investigate Detected Anomalies",
        description: `${anomalies} potential anomalie(s) were detected. Verify unusual numeric values against the original data source.`,
        priority: "Medium"
      });
    }

    if (!items.length) {
      items.push({
        title: "Dataset Looks Good",
        description: "No missing values, duplicate rows or anomalies were reported by the current analysis. Continue monitoring data quality as new data is added.",
        priority: "Good"
      });
    }

    return items;
  })();

  // Download the quality report.
  const downloadQualityReport = () => {
    if (!data) return;

    const reportLines = [
      "DATASENSE AI - DATA QUALITY REPORT",
      "=================================",
      `Dataset: ${data.filename || file?.name || "Uploaded dataset"}`,
      `Generated: ${new Date().toLocaleString()}`,
      "",
      "DATASET OVERVIEW",
      `Total rows: ${totalRows}`,
      `Total columns: ${totalColumns}`,
      "",
      "DATA QUALITY SUMMARY",
      `Quality score: ${qualityScore}/100`,
      `Missing values: ${metrics[0].value}`,
      `Duplicate rows: ${metrics[1].value}`,
      `Anomalies detected: ${metrics[2].value}`,
      "",
      "COLUMN-WISE PROFILE",
      "Column | Data type | Missing values | Unique values",
      ...columnProfiles.map(
        (column) =>
          `${column.name} | ${column.type} | ${column.missing} | ${column.unique}`
      ),
      "",
      "Generated by DataSense AI"
    ];

    const blob = new Blob([reportLines.join("\n")], {
      type: "text/plain;charset=utf-8"
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `DataSense_Report_${(
      data.filename || file?.name || "dataset"
    ).replace(/\.csv$/i, "")}.txt`;

    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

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

        <section className="overview-grid">
          <div className="result-card">
            <span>Quality Score</span>
            <div className="score-number">
              {recordQuality.quality_score ?? 0}<small>/100</small>
            </div>
          </div>
          <div className="result-card">
            <span>Total Rows</span>
            <div className="metric-number">
              {recordOverview.total_rows ?? 0}
            </div>
          </div>
          <div className="result-card">
            <span>Total Columns</span>
            <div className="metric-number">
              {recordOverview.total_columns ?? 0}
            </div>
          </div>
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
                  <td><strong>{column.column_name}</strong></td>
                  <td>{column.data_type}</td>
                  <td>{column.missing_values}</td>
                  <td>{column.unique_values}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <p className="history-date">
          Analysis date: {formatDate(record.created_at)}
        </p>
      </section>
    );
  };

  // Authentication loading screen.
  if (authChecking) {
    return (
      <div className="auth-screen">
        <div className="auth-card">
          <LoaderCircle className="spin" size={30} />
          <p>Verifying your session...</p>
        </div>
      </div>
    );
  }

  // Login and registration screen.
  if (!user) {
    return (
      <div className="auth-screen">
        <div className="auth-card">
          <div className="auth-brand-icon">
            <Database size={28} />
          </div>

          <h1>DataSense <span>AI</span></h1>
          <p className="auth-subtitle">
            AI-Powered Data Quality Monitoring Platform
          </p>

          <div className="auth-tabs">
            <button
              className={authMode === "login" ? "selected" : ""}
              onClick={() => {
                setAuthMode("login");
                setAuthError("");
                setAuthMessage("");
              }}
            >
              <LogIn size={16} /> Login
            </button>
            <button
              className={authMode === "register" ? "selected" : ""}
              onClick={() => {
                setAuthMode("register");
                setAuthError("");
                setAuthMessage("");
              }}
            >
              <UserPlus size={16} /> Register
            </button>
          </div>

          <form onSubmit={handleAuthSubmit} className="auth-form">
            {authMode === "register" && (
              <label>
                <span><User size={16} /> Full Name</span>
                <input
                  name="name"
                  type="text"
                  placeholder="Enter your name"
                  value={authForm.name}
                  onChange={handleAuthChange}
                  required
                />
              </label>
            )}

            <label>
              <span><Mail size={16} /> Email Address</span>
              <input
                name="email"
                type="email"
                placeholder="Enter your email"
                value={authForm.email}
                onChange={handleAuthChange}
                required
              />
            </label>

            <label>
              <span><Lock size={16} /> Password</span>
              <input
                name="password"
                type="password"
                placeholder="Enter your password"
                value={authForm.password}
                onChange={handleAuthChange}
                minLength={8}
                required
              />
            </label>

            {authError && (
              <div className="error-message">{authError}</div>
            )}

            {authMessage && (
              <div className="auth-message">{authMessage}</div>
            )}

            <button
              className="auth-submit"
              type="submit"
              disabled={authLoading}
            >
              {authLoading ? (
                <>
                  <LoaderCircle className="spin" size={18} />
                  Please wait...
                </>
              ) : authMode === "login" ? (
                <>
                  <LogIn size={18} /> Login to Dashboard
                </>
              ) : (
                <>
                  <UserPlus size={18} /> Create Account
                </>
              )}
            </button>
          </form>

          <p className="auth-footer">
            Secure access to your data quality workspace.
          </p>
        </div>
      </div>
    );
  }

  const pageTitles = {
    dashboard: "Data Quality Dashboard",
    profiling: "Data Profiling",
    report: "Quality Report",
    recommendations: "Quality Recommendations",
    history: "Analysis History"
  };

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon"><Database size={23} /></div>
          <div>
            <h2>DataSense <span>AI</span></h2>
            <p>DATA QUALITY PLATFORM</p>
          </div>
        </div>

        <div className="nav-label">WORKSPACE</div>

        {[
          ["dashboard", BarChart3, "Dashboard"],
          ["profiling", TableProperties, "Data Profiling"],
          ["report", FileText, "Quality Report"],
          ["recommendations", Lightbulb, "Quality Recommendations"],
          ["history", History, "Analysis History"]
        ].map(([page, Icon, label]) => (
          <button
            key={page}
            className={`nav-item ${activePage === page ? "active" : ""}`}
            onClick={() => page === "history" ? openHistory() : setActivePage(page)}
          >
            <Icon size={18} /> {label}
          </button>
        ))}

        <div className="nav-label second-label">OVERVIEW</div>

        <div className="sidebar-note">
          <Activity size={18} />
          <p>Monitor, validate and understand your dataset quality.</p>
        </div>

        <div className="account-panel">
          <div className="account-avatar">
            {(user.name || user.email || "U").charAt(0).toUpperCase()}
          </div>
          <div className="account-info">
            <strong>{user.name || "User"}</strong>
            <small>{user.email}</small>
          </div>
          <button className="logout-button" onClick={logout} title="Logout">
            <LogOut size={17} />
          </button>
        </div>

        <div className="sidebar-footer">
          <div className="status-dot" />
          Backend API
          <span>Connected</span>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div>
            <p className="breadcrumb">
              Workspace / {pageTitles[activePage]}
            </p>
            <h1>{pageTitles[activePage]}</h1>
          </div>
          <div className="topbar-right">
            <span className="live-dot" />
            Analysis workspace
          </div>
        </header>

        {/* DASHBOARD */}
        {activePage === "dashboard" && (
          <>
            <section className="welcome-section">
              <p className="eyebrow">DATA INTELLIGENCE</p>
              <h2>Understand your data. <span>Improve its quality.</span></h2>
              <p className="welcome-text">
                Upload a dataset to identify quality issues, detect anomalies
                and get a clear picture of your data.
              </p>
            </section>

            <section className="upload-card">
              <div className="section-heading">
                <div className="heading-icon"><Upload size={19} /></div>
                <div>
                  <h3>Upload your dataset</h3>
                  <p>Select a CSV file for quality analysis.</p>
                </div>
              </div>

              <label className="drop-zone">
                <input type="file" accept=".csv,text/csv" onChange={handleFileChange} />
                <div className="upload-icon"><FileSpreadsheet size={28} /></div>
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
                  <><LoaderCircle className="spin" size={18} /> Analysing dataset...</>
                ) : (
                  <><Activity size={18} /> Analyse Dataset</>
                )}
              </button>

              {error && <div className="error-message">{error}</div>}
            </section>

            {data ? (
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
                  <div className="result-card">
                    <div className="result-card-top">
                      <span>Data Quality Score</span>
                      <CheckCircle size={19} />
                    </div>
                    <div className="score-number">
                      {qualityScore}<small>/100</small>
                    </div>
                    <div className="score-track">
                      <div style={{ width: `${Math.min(100, Math.max(0, Number(qualityScore) || 0))}%` }} />
                    </div>
                    <p>Overall dataset quality</p>
                  </div>

                  <div className="result-card">
                    <div className="result-card-top">
                      <span>Total Rows</span><Database size={19} />
                    </div>
                    <div className="metric-number">{totalRows}</div>
                    <p>Records in your dataset</p>
                  </div>

                  <div className="result-card">
                    <div className="result-card-top">
                      <span>Total Columns</span><BarChart3 size={19} />
                    </div>
                    <div className="metric-number">{totalColumns}</div>
                    <p>Features in your dataset</p>
                  </div>
                </section>

                <section className="metrics-grid">
                  {metrics.map((metric) => {
                    const Icon = metric.icon;
                    return (
                      <div className="result-card small-card" key={metric.label}>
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

                  {columnProfiles.length ? (
                    <>
                      <div className="chart-area">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={columnProfiles}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} />
                            <XAxis dataKey="name" />
                            <YAxis allowDecimals={false} />
                            <Tooltip />
                            <Bar dataKey="missing" fill="#6d7cf5" radius={[5, 5, 0, 0]} />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                      <div className="table-wrap">
                        <table>
                          <thead>
                            <tr>
                              <th>Column</th><th>Data Type</th>
                              <th>Missing Values</th><th>Unique Values</th>
                            </tr>
                          </thead>
                          <tbody>
                            {columnProfiles.map((column, index) => (
                              <tr key={`${column.name}-${index}`}>
                                <td><strong>{column.name}</strong></td>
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
                    <p className="empty-note">Column profile details were not returned by the API.</p>
                  )}
                </section>
              </>
            ) : (
              <div className="empty-state">
                <div className="empty-icon"><BarChart3 size={24} /></div>
                <h3>Your analysis will appear here</h3>
                <p>Upload a CSV dataset and click Analyse Dataset to see your results.</p>
              </div>
            )}
          </>
        )}

        {/* DATA PROFILING */}
        {activePage === "profiling" && (
          <section className="page-section">
            {data ? (
              <>
                <div className="results-heading">
                  <div>
                    <p className="eyebrow">DATASET STRUCTURE</p>
                    <h2>Data Profiling</h2>
                    <p>Column-wise statistics and data characteristics</p>
                  </div>
                  <TableProperties size={24} />
                </div>

                <section className="overview-grid">
                  <div className="result-card">
                    <span>Total Rows</span>
                    <div className="metric-number">{totalRows}</div>
                  </div>
                  <div className="result-card">
                    <span>Total Columns</span>
                    <div className="metric-number">{totalColumns}</div>
                  </div>
                  <div className="result-card">
                    <span>Total Cells</span>
                    <div className="metric-number">
                      {getValue(overview, ["total_cells"], totalRows * totalColumns)}
                    </div>
                  </div>
                </section>

                <section className="analysis-card">
                  <div className="card-heading">
                    <div>
                      <h3>Missing Values by Column</h3>
                      <p>Distribution of incomplete values across columns</p>
                    </div>
                    <BarChart3 size={20} />
                  </div>
                  <div className="chart-area">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={columnProfiles}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} />
                        <XAxis dataKey="name" />
                        <YAxis allowDecimals={false} />
                        <Tooltip />
                        <Bar dataKey="missing" fill="#6d7cf5" radius={[5, 5, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </section>

                <section className="analysis-card">
                  <div className="card-heading">
                    <div>
                      <h3>Column Profile Details</h3>
                      <p>Data type, missing values and unique values</p>
                    </div>
                    <FileSpreadsheet size={20} />
                  </div>
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Column Name</th><th>Data Type</th>
                          <th>Missing Values</th><th>Unique Values</th>
                        </tr>
                      </thead>
                      <tbody>
                        {columnProfiles.map((column, index) => (
                          <tr key={`profile-${index}`}>
                            <td><strong>{column.name}</strong></td>
                            <td>{column.type}</td>
                            <td>{column.missing}</td>
                            <td>{column.unique}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              </>
            ) : (
              <EmptyModule
                icon={TableProperties}
                title="No dataset to profile"
                description="Upload and analyse a CSV dataset from the Dashboard first."
                onClick={() => setActivePage("dashboard")}
              />
            )}
          </section>
        )}

        {/* QUALITY REPORT */}
        {activePage === "report" && (
          <section className="page-section">
            {data ? (
              <>
                <div className="results-heading">
                  <div>
                    <p className="eyebrow">GENERATED REPORT</p>
                    <h2>Data Quality Report</h2>
                    <p>{data.filename || file?.name || "Uploaded dataset"}</p>
                  </div>
                  <button className="analyze-button" onClick={downloadQualityReport}>
                    <Download size={18} /> Download Report
                  </button>
                </div>

                <section className="overview-grid">
                  <div className="result-card">
                    <span>Data Quality Score</span>
                    <div className="score-number">{qualityScore}<small>/100</small></div>
                  </div>
                  <div className="result-card">
                    <span>Total Rows</span>
                    <div className="metric-number">{totalRows}</div>
                  </div>
                  <div className="result-card">
                    <span>Total Columns</span>
                    <div className="metric-number">{totalColumns}</div>
                  </div>
                </section>

                <section className="metrics-grid">
                  {metrics.map((metric) => {
                    const Icon = metric.icon;
                    return (
                      <div className="result-card small-card" key={metric.label}>
                        <div className={`metric-icon ${metric.color}`}>
                          <Icon size={19} />
                        </div>
                        <div><p>{metric.label}</p><h3>{metric.value}</h3></div>
                      </div>
                    );
                  })}
                </section>

                <section className="analysis-card">
                  <div className="card-heading">
                    <div>
                      <h3>Column-wise Report</h3>
                      <p>Detailed profile of each dataset column</p>
                    </div>
                    <FileText size={20} />
                  </div>
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Column</th><th>Data Type</th>
                          <th>Missing Values</th><th>Unique Values</th>
                        </tr>
                      </thead>
                      <tbody>
                        {columnProfiles.map((column, index) => (
                          <tr key={`report-${index}`}>
                            <td><strong>{column.name}</strong></td>
                            <td>{column.type}</td>
                            <td>{column.missing}</td>
                            <td>{column.unique}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <p className="empty-note">Report generated by DataSense AI.</p>
                </section>
              </>
            ) : (
              <EmptyModule
                icon={FileText}
                title="No report available yet"
                description="Analyse a CSV dataset to generate a quality report."
                onClick={() => setActivePage("dashboard")}
              />
            )}
          </section>
        )}

        {/* QUALITY RECOMMENDATIONS */}
        {activePage === "recommendations" && (
          <section className="page-section">
            {data ? (
              <>
                <div className="results-heading">
                  <div>
                    <p className="eyebrow">DATA QUALITY INSIGHTS</p>
                    <h2>Quality Recommendations</h2>
                    <p>Suggested actions based on detected data quality issues</p>
                  </div>
                  <Lightbulb size={24} />
                </div>

                <section className="overview-grid">
                  <div className="result-card">
                    <span>Current Quality Score</span>
                    <div className="score-number">{qualityScore}<small>/100</small></div>
                  </div>
                  <div className="result-card">
                    <span>Issues Found</span>
                    <div className="metric-number">
                      {metrics.reduce((sum, item) => sum + Number(item.value || 0), 0)}
                    </div>
                  </div>
                  <div className="result-card">
                    <span>Action Items</span>
                    <div className="metric-number">{recommendations.length}</div>
                  </div>
                </section>

                <section className="analysis-card">
                  <div className="card-heading">
                    <div>
                      <h3>Recommended Actions</h3>
                      <p>Review these suggestions to improve dataset quality</p>
                    </div>
                    <Lightbulb size={20} />
                  </div>

                  <div className="recommendation-list">
                    {recommendations.map((item, index) => (
                      <div className="result-card recommendation-item" key={index}>
                        <div className={`metric-icon ${item.priority === "High" ? "orange" : item.priority === "Good" ? "green" : "blue"}`}>
                          {item.priority === "Good" ? <CheckCircle size={19} /> : <Lightbulb size={19} />}
                        </div>
                        <div>
                          <div className="recommendation-title">
                            <h3>{item.title}</h3>
                            <span className={`priority ${item.priority.toLowerCase()}`}>
                              {item.priority} Priority
                            </span>
                          </div>
                          <p>{item.description}</p>
                        </div>
                      </div>
                    ))}
                  </div>

                  <p className="empty-note">
                    Recommendations are generated from the dataset analysis metrics.
                  </p>
                </section>

                <section className="analysis-card">
                  <div className="card-heading">
                    <div>
                      <h3>Gemini AI Insights</h3>
                      <p>Get an AI-generated assessment and recommendations for this dataset.</p>
                    </div>
                    <Sparkles size={21} />
                  </div>

                  <button
                    className="analyze-button"
                    onClick={generateAIRecommendations}
                    disabled={aiLoading}
                  >
                    {aiLoading ? (
                      <><LoaderCircle className="spin" size={17} /> Generating AI Insights...</>
                    ) : (
                      <><Sparkles size={17} /> {aiRecommendations ? "Regenerate AI Insights" : "Generate AI Insights"}</>
                    )}
                  </button>

                  {aiError && <div className="error-message">{aiError}</div>}

                  {aiRecommendations && (
                    <div className="result-card ai-result">
                      <div className="ai-result-heading">
                        <Sparkles size={18} />
                        <strong>AI-Generated Recommendations</strong>
                      </div>
                      <AIFormattedResponse content={aiRecommendations} />
                    </div>
                  )}
                </section>
              </>
            ) : (
              <EmptyModule
                icon={Lightbulb}
                title="No recommendations available"
                description="Analyse a CSV dataset to generate quality recommendations."
                onClick={() => setActivePage("dashboard")}
              />
            )}
          </section>
        )}

        {/* ANALYSIS HISTORY */}
        {activePage === "history" && (
          <section className="page-section">
            {selectedHistory ? (
              <>
                <button
                  className="secondary-button"
                  onClick={() => setSelectedHistory(null)}
                >
                  <ArrowLeft size={17} /> Back to History
                </button>
                {renderHistoryDetails(selectedHistory)}
              </>
            ) : (
              <>
                <div className="results-heading">
                  <div>
                    <p className="eyebrow">SAVED DATASETS</p>
                    <h2>Previous Analyses</h2>
                    <p>View and access your previously analysed datasets.</p>
                  </div>
                  <button
                    className="secondary-button"
                    onClick={fetchHistory}
                    disabled={historyLoading}
                  >
                    <RefreshCw size={16} /> Refresh
                  </button>
                </div>

                {historyLoading && (
                  <div className="empty-state">
                    <LoaderCircle className="spin" size={28} />
                    <h3>Loading analysis history...</h3>
                  </div>
                )}

                {historyError && <div className="error-message">{historyError}</div>}

                {!historyLoading && !historyError && historyRecords.length === 0 && (
                  <div className="empty-state">
                    <div className="empty-icon"><History size={24} /></div>
                    <h3>No analysis history found</h3>
                    <p>Your saved dataset analyses will appear here after you upload and analyse a CSV file.</p>
                  </div>
                )}

                {!historyLoading && historyRecords.length > 0 && (
                  <div className="history-grid">
                    {historyRecords.map((record) => (
                      <div className="result-card history-card" key={record.analysis_id}>
                        <div className="history-card-heading">
                          <div className="metric-icon blue"><FileSpreadsheet size={20} /></div>
                          <div>
                            <h3>{record.filename}</h3>
                            <small>Analysis ID: #{record.analysis_id}</small>
                          </div>
                        </div>

                        <p><strong>Quality Score:</strong> {record.data_quality?.quality_score ?? 0}/100</p>
                        <p><strong>Rows:</strong> {record.dataset_overview?.total_rows ?? 0}</p>
                        <p><strong>Columns:</strong> {record.dataset_overview?.total_columns ?? 0}</p>
                        <p className="history-date">
                          <Clock size={15} /> {formatDate(record.created_at)}
                        </p>

                        <button
                          className="history-view-button"
                          onClick={() => setSelectedHistory(record)}
                        >
                          <Eye size={17} /> View Details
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

function EmptyModule({ icon: Icon, title, description, onClick }) {
  return (
    <div className="empty-state">
      <div className="empty-icon"><Icon size={24} /></div>
      <h3>{title}</h3>
      <p>{description}</p>
      <button className="analyze-button" onClick={onClick}>
        Go to Dashboard
      </button>
    </div>
  );
}

export default App;