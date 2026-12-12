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
  FileText,
  Download,
  TableProperties,
  Lightbulb,
  Sparkles,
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


// Render Gemini Markdown safely as formatted React elements.
function formatInlineMarkdown(text, keyPrefix = "inline") {
  const cleaned = String(text)
    .replace(/\\\*\\\*/g, "**")
    .replace(/\\\*/g, "*")
    .replace(/\\`/g, "`")
    .replace(/\\_/g, "_");

  const tokenPattern = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g;
  const parts = cleaned.split(tokenPattern);

  return parts.map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return <strong key={`${keyPrefix}-${index}`}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code key={`${keyPrefix}-${index}`} style={{ background: "#f1f3f5", padding: "2px 5px", borderRadius: "4px" }}>
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith("*") && part.endsWith("*")) {
      return <em key={`${keyPrefix}-${index}`}>{part.slice(1, -1)}</em>;
    }
    return part;
  });
}

function AIFormattedResponse({ content }) {
  const normalized = String(content || "")
    .replace(/\\\*\\\*/g, "**")
    .replace(/\\\*/g, "*")
    .replace(/\\`/g, "`")
    .replace(/\r\n/g, "\n");

  const lines = normalized.split("\n");
  const blocks = [];
  let paragraph = [];
  let listItems = [];

  const flushParagraph = () => {
    if (!paragraph.length) return;
    blocks.push(
      <p key={`p-${blocks.length}`} style={{ margin: "0 0 12px", lineHeight: 1.75 }}>
        {formatInlineMarkdown(paragraph.join(" "), `p-${blocks.length}`)}
      </p>
    );
    paragraph = [];
  };

  const flushList = () => {
    if (!listItems.length) return;
    blocks.push(
      <ul key={`ul-${blocks.length}`} style={{ margin: "0 0 14px", paddingLeft: "24px" }}>
        {listItems.map((item, index) => (
          <li key={index} style={{ marginBottom: "7px", lineHeight: 1.7 }}>
            {formatInlineMarkdown(item, `li-${blocks.length}-${index}`)}
          </li>
        ))}
      </ul>
    );
    listItems = [];
  };

  lines.forEach((rawLine) => {
    const line = rawLine.trim();

    // Ignore Markdown horizontal separators such as ---, ***, and ___
    if (/^\\?(?:-{3,}|\*{3,}|_{3,})$/.test(line)) {
      flushParagraph();
      flushList();
      return;
    }

    if (!line) {
      flushParagraph();
      flushList();
      return;
    }

    const heading = line.match(/^#{1,3}\s+(.+)$/);
    if (heading) {
      flushParagraph(); flushList();
      blocks.push(
        <h4 key={`h-${blocks.length}`} style={{ margin: "18px 0 9px", fontSize: "16px", fontWeight: 700, color: "#202938" }}>
          {formatInlineMarkdown(heading[1], `h-${blocks.length}`)}
        </h4>
      );
      return;
    }

    const bullet = line.match(/^(?:[-*•]|\d+[.)])\s+(.+)$/);
    if (bullet) { flushParagraph(); listItems.push(bullet[1]); return; }

    flushList();
    paragraph.push(line);
  });

  flushParagraph();
  flushList();

  return <div>{blocks}</div>;
}

function App() {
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

  // Handle CSV selection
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

  // Analyse uploaded dataset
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

  // Generate Gemini AI recommendations for the current analysis
  const generateAIRecommendations = async () => {
    if (!data?.analysis_id) {
      setAiError("Analysis ID is missing. Please analyse the dataset again.");
      return;
    }

    setAiLoading(true);
    setAiError("");
    setAiRecommendations("");

    try {
      const response = await fetch(
        `${API_BASE}/ai-recommendations/${data.analysis_id}`
      );
      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          typeof result.detail === "string"
            ? result.detail
            : "Unable to generate AI recommendations."
        );
      }

      setAiRecommendations(result.ai_recommendations || "No AI recommendations were returned.");
    } catch (err) {
      setAiError(
        err.message === "Failed to fetch"
          ? "Cannot connect to the backend. Make sure FastAPI is running."
          : err.message
      );
    } finally {
      setAiLoading(false);
    }
  };

  // Fetch analysis history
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

  // Extract analysis values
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

  // Column profiles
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

  // Quality metrics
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

  // Generate rule-based recommendations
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
        priority: "High",
      });
    }

    if (duplicates > 0) {
      items.push({
        title: "Review Duplicate Records",
        description: `${duplicates} duplicate row(s) were detected. Check whether they represent repeated records before removing them.`,
        priority: "Medium",
      });
    }

    if (anomalies > 0) {
      items.push({
        title: "Investigate Detected Anomalies",
        description: `${anomalies} potential anomalie(s) were detected. Verify unusual numeric values against the original data source.`,
        priority: "Medium",
      });
    }

    if (items.length === 0) {
      items.push({
        title: "Dataset Looks Good",
        description:
          "No missing values, duplicate rows or anomalies were reported by the current analysis. Continue monitoring data quality as new data is added.",
        priority: "Good",
      });
    }

    return items;
  })();

  // Download quality report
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
      `Missing values: ${metrics[0]?.value ?? 0}`,
      `Duplicate rows: ${metrics[1]?.value ?? 0}`,
      `Anomalies detected: ${metrics[2]?.value ?? 0}`,
      "",
      "COLUMN-WISE PROFILE",
      "Column | Data type | Missing values | Unique values",
      ...columnProfiles.map(
        (column) =>
          `${column.name} | ${column.type} | ${column.missing} | ${column.unique}`
      ),
      "",
      "Generated by DataSense AI",
    ];

    const blob = new Blob([reportLines.join("\n")], {
      type: "text/plain;charset=utf-8",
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

  // History details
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
      {/* SIDEBAR */}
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
          <BarChart3 size={18} />
          Dashboard
        </button>

        <button
          className={`nav-item ${
            activePage === "profiling" ? "active" : ""
          }`}
          onClick={() => setActivePage("profiling")}

        >
          <TableProperties size={18} />
          Data Profiling
        </button>

        <button
          className={`nav-item ${
            activePage === "report" ? "active" : ""
          }`}
          onClick={() => setActivePage("report")}
        
        >
          <FileText size={18} />
          Quality Report
        </button>

        <button
          className={`nav-item ${
            activePage === "recommendations" ? "active" : ""
          }`}
          onClick={() => setActivePage("recommendations")}
          
        >
          <Lightbulb size={18} />
          Quality Recommendations
        </button>

        <button
          className={`nav-item ${
            activePage === "history" ? "active" : ""
          }`}
          onClick={openHistory}
        >
          <History size={18} />
          Analysis History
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

      {/* MAIN CONTENT */}
      <main className="main-content">
        <header className="topbar">
          <div>
            <p className="breadcrumb">
              Workspace /{" "}
              {activePage === "history"
                ? "Analysis History"
                : activePage === "report"
                ? "Quality Report"
                : activePage === "profiling"
                ? "Data Profiling"
                : activePage === "recommendations"
                ? "Quality Recommendations"
                : "Dashboard"}
            </p>

            <h1>
              {activePage === "history"
                ? "Analysis History"
                : activePage === "report"
                ? "Quality Report"
                : activePage === "profiling"
                ? "Data Profiling"
                : activePage === "recommendations"
                ? "Quality Recommendations"
                : "Data Quality Dashboard"}
            </h1>
          </div>

          <div className="topbar-right">
            <span className="live-dot" />
            Analysis workspace
          </div>
        </header>

        {/* DASHBOARD MODULE */}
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
                    <CheckCircle size={16} />
                    Analysis complete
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

        {/* DATA PROFILING MODULE */}
        {activePage === "profiling" && (
          <section style={{ marginTop: "28px" }}>
            {data ? (
              <>
                <div className="results-heading">
                  <div>
                    <p className="eyebrow">DATASET STRUCTURE</p>
                    <h2>Data Profiling</h2>
                    <p>
                      Column-wise statistics and data characteristics
                    </p>
                  </div>
                  <TableProperties size={24} />
                </div>

                <section className="overview-grid">
                  <div className="result-card">
                    <div className="result-card-top">
                      <span>Total Rows</span>
                      <Database size={19} />
                    </div>
                    <div className="metric-number">{totalRows}</div>
                  </div>

                  <div className="result-card">
                    <div className="result-card-top">
                      <span>Total Columns</span>
                      <BarChart3 size={19} />
                    </div>
                    <div className="metric-number">{totalColumns}</div>
                  </div>

                  <div className="result-card">
                    <div className="result-card-top">
                      <span>Total Cells</span>
                      <TableProperties size={19} />
                    </div>
                    <div className="metric-number">
                      {getValue(
                        overview,
                        ["total_cells"],
                        totalRows * totalColumns
                      )}
                    </div>
                  </div>
                </section>

                <section className="analysis-card">
                  <div className="card-heading">
                    <div>
                      <h3>Missing Values by Column</h3>
                      <p>
                        Distribution of incomplete values across columns
                      </p>
                    </div>
                    <BarChart3 size={20} />
                  </div>

                  {columnProfiles.length > 0 ? (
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
                  ) : (
                    <p className="empty-note">
                      No column profile data is available.
                    </p>
                  )}
                </section>

                <section className="analysis-card">
                  <div className="card-heading">
                    <div>
                      <h3>Column Profile Details</h3>
                      <p>
                        Data type, missing values and unique values for every
                        column
                      </p>
                    </div>
                    <FileSpreadsheet size={20} />
                  </div>

                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Column Name</th>
                          <th>Data Type</th>
                          <th>Missing Values</th>
                          <th>Unique Values</th>
                        </tr>
                      </thead>

                      <tbody>
                        {columnProfiles.map((column, index) => (
                          <tr key={`profile-${column.name}-${index}`}>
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
                </section>
              </>
            ) : (
              <div className="empty-state">
                <div className="empty-icon">
                  <TableProperties size={24} />
                </div>
                <h3>No dataset to profile</h3>
                <p>
                  Upload and analyse a CSV dataset from the Dashboard first.
                </p>
                <button
                  className="analyze-button"
                  onClick={() => setActivePage("dashboard")}
                >
                  Go to Dashboard
                </button>
              </div>
            )}
          </section>
        )}

        {/* QUALITY REPORT MODULE */}
        {activePage === "report" && (
          <section style={{ marginTop: "28px" }}>
            {data ? (
              <>
                <div className="results-heading">
                  <div>
                    <p className="eyebrow">GENERATED REPORT</p>
                    <h2>Data Quality Report</h2>
                    <p>
                      {data.filename || file?.name || "Uploaded dataset"}
                    </p>
                  </div>

                  <button
                    onClick={downloadQualityReport}
                    className="analyze-button"
                    style={{
                      width: "auto",
                      display: "flex",
                      alignItems: "center",
                      gap: "8px",
                    }}
                  >
                    <Download size={18} />
                    Download Report
                  </button>
                </div>

                <section className="overview-grid">
                  <div className="result-card score-card">
                    <div className="result-card-top">
                      <span>Data Quality Score</span>
                      <CheckCircle size={19} />
                    </div>
                    <div className="score-number">
                      {qualityScore}
                      <small>/100</small>
                    </div>
                  </div>

                  <div className="result-card">
                    <div className="result-card-top">
                      <span>Total Rows</span>
                      <Database size={19} />
                    </div>
                    <div className="metric-number">{totalRows}</div>
                  </div>

                  <div className="result-card">
                    <div className="result-card-top">
                      <span>Total Columns</span>
                      <BarChart3 size={19} />
                    </div>
                    <div className="metric-number">{totalColumns}</div>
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
                      <h3>Column-wise Report</h3>
                      <p>Detailed profile of each dataset column</p>
                    </div>
                    <FileText size={20} />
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
                          <tr key={`${column.name}-report-${index}`}>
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

                  <p style={{ marginTop: "16px", color: "#777" }}>
                    Report generated by DataSense AI.
                  </p>
                </section>
              </>
            ) : (
              <div className="empty-state">
                <div className="empty-icon">
                  <FileText size={24} />
                </div>
                <h3>No report available yet</h3>
                <p>
                  Analyse a CSV dataset to generate a quality report.
                </p>
                <button
                  onClick={() => setActivePage("dashboard")}
                  className="analyze-button"
                >
                  Go to Dashboard
                </button>
              </div>
            )}
          </section>
        )}

        {/* QUALITY RECOMMENDATIONS MODULE */}
        {activePage === "recommendations" && (
          <section style={{ marginTop: "28px" }}>
            {data ? (
              <>
                <div className="results-heading">
                  <div>
                    <p className="eyebrow">DATA QUALITY INSIGHTS</p>
                    <h2>Quality Recommendations</h2>
                    <p>
                      Suggested actions based on detected data quality issues
                    </p>
                  </div>
                  <Lightbulb size={24} />
                </div>

                <section className="overview-grid">
                  <div className="result-card score-card">
                    <div className="result-card-top">
                      <span>Current Quality Score</span>
                      <CheckCircle size={19} />
                    </div>
                    <div className="score-number">
                      {qualityScore}
                      <small>/100</small>
                    </div>
                  </div>

                  <div className="result-card">
                    <div className="result-card-top">
                      <span>Issues Found</span>
                      <AlertTriangle size={19} />
                    </div>
                    <div className="metric-number">
                      {Number(metrics[0].value) +
                        Number(metrics[1].value) +
                        Number(metrics[2].value)}
                    </div>
                  </div>

                  <div className="result-card">
                    <div className="result-card-top">
                      <span>Action Items</span>
                      <Lightbulb size={19} />
                    </div>
                    <div className="metric-number">
                      {recommendations.length}
                    </div>
                  </div>
                </section>

                <section className="analysis-card">
                  <div className="card-heading">
                    <div>
                      <h3>Recommended Actions</h3>
                      <p>
                        Review these suggestions to improve dataset quality
                      </p>
                    </div>
                    <Lightbulb size={20} />
                  </div>

                  <div style={{ display: "grid", gap: "14px" }}>
                    {recommendations.map((item, index) => (
                      <div
                        key={`recommendation-${index}`}
                        className="result-card"
                        style={{
                          padding: "18px",
                          display: "flex",
                          gap: "14px",
                          alignItems: "flex-start",
                        }}
                      >
                        <div
                          className={`metric-icon ${
                            item.priority === "High"
                              ? "orange"
                              : item.priority === "Good"
                              ? "green"
                              : "blue"
                          }`}
                        >
                          {item.priority === "Good" ? (
                            <CheckCircle size={19} />
                          ) : (
                            <Lightbulb size={19} />
                          )}
                        </div>

                        <div>
                          <div
                            style={{
                              display: "flex",
                              gap: "10px",
                              alignItems: "center",
                              flexWrap: "wrap",
                            }}
                          >
                            <h3 style={{ margin: 0 }}>
                              {item.title}
                            </h3>

                            <span
                              style={{
                                fontSize: "12px",
                                fontWeight: 700,
                                padding: "4px 9px",
                                borderRadius: "20px",
                                background:
                                  item.priority === "High"
                                    ? "#fff0e6"
                                    : item.priority === "Good"
                                    ? "#e8f7ee"
                                    : "#edf1ff",
                                color:
                                  item.priority === "High"
                                    ? "#b65a16"
                                    : item.priority === "Good"
                                    ? "#23834d"
                                    : "#5368e8",
                              }}
                            >
                              {item.priority} Priority
                            </span>
                          </div>

                          <p
                            style={{
                              margin: "8px 0 0",
                              color: "#667085",
                              lineHeight: 1.6,
                            }}
                          >
                            {item.description}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>

                  <p
                    style={{
                      marginTop: "18px",
                      color: "#777",
                      fontSize: "13px",
                    }}
                  >
                    Recommendations are currently rule-based and generated
                    from the analysis metrics.
                  </p>
                </section>

                <section className="analysis-card" style={{ marginTop: "20px" }}>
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
                    style={{ display: "inline-flex", alignItems: "center", gap: "9px" }}
                  >
                    {aiLoading ? (
                      <>
                        <LoaderCircle size={17} className="spin" />
                        Generating AI Insights...
                      </>
                    ) : (
                      <>
                        <Sparkles size={17} />
                        {aiRecommendations ? "Regenerate AI Insights" : "Generate AI Insights"}
                      </>
                    )}
                  </button>

                  {aiError && (
                    <p role="alert" style={{ color: "#c0392b", marginTop: "14px" }}>
                      {aiError}
                    </p>
                  )}

                  {aiRecommendations && (
                    <div
                      className="result-card"
                      style={{ marginTop: "18px", padding: "20px", lineHeight: 1.7 }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "12px" }}>
                        <Sparkles size={18} />
                        <strong>AI-Generated Recommendations</strong>
                      </div>
                      <AIFormattedResponse content={aiRecommendations} />
                    </div>
                  )}
                </section>
              </>
            ) : (
              <div className="empty-state">
                <div className="empty-icon">
                  <Lightbulb size={24} />
                </div>
                <h3>No recommendations available</h3>
                <p>
                  Analyse a CSV dataset to generate quality recommendations.
                </p>
                <button
                  className="analyze-button"
                  onClick={() => setActivePage("dashboard")}
                >
                  Go to Dashboard
                </button>
              </div>
            )}
          </section>
        )}

        {/* ANALYSIS HISTORY MODULE */}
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