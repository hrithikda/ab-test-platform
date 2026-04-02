import { useState } from "react"
import { useNavigate } from "react-router-dom"
import { previewCSV, createExperiment } from "../api"
import { Upload, ChevronRight, ChevronLeft, Check } from "lucide-react"

const TEST_TYPES = [
  { value: "proportions", label: "Proportions", desc: "Conversion rates, click-through rates, binary outcomes" },
  { value: "continuous", label: "Continuous", desc: "Revenue, session duration, any numeric metric" },
  { value: "multivariant", label: "Multivariant", desc: "Three or more variants tested simultaneously" },
  { value: "sequential", label: "Sequential", desc: "Monitor continuously and stop early when confident" }
]

export default function NewExperiment() {
  const navigate = useNavigate()
  const [step, setStep] = useState(1)
  const [file, setFile] = useState(null)
  const [preview, setPreview] = useState(null)
  const [loadingPreview, setLoadingPreview] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState(null)

  const [config, setConfig] = useState({
    name: "",
    description: "",
    test_type: "proportions",
    metric_column: "",
    variant_column: "",
    control_variant: "",
    alpha: 0.05,
    power: 0.80
  })

  const handleFileChange = async (e) => {
    const f = e.target.files[0]
    if (!f) return
    setFile(f)
    setError(null)
    setLoadingPreview(true)
    try {
      const res = await previewCSV(f)
      setPreview(res.data)
      const metricCol = res.data.columns.find(c => c.likely_binary_metric || c.likely_metric)
      const variantCol = res.data.columns.find(c => c.likely_variant)
      setConfig(prev => ({
        ...prev,
        metric_column: metricCol?.name || "",
        variant_column: variantCol?.name || "",
        control_variant: ""
      }))
    } catch (e) {
      setError("Could not parse CSV. Make sure it is a valid file.")
    } finally {
      setLoadingPreview(false)
    }
  }

  const handleSubmit = async () => {
    setSubmitting(true)
    setError(null)
    try {
      const res = await createExperiment(config, file)
      navigate(`/results/${res.data.id}`)
    } catch (e) {
      setError("Failed to create experiment. Check your configuration.")
      setSubmitting(false)
    }
  }

  const variantOptions = preview
    ? preview.columns.find(c => c.name === config.variant_column)?.sample_values || []
    : []

  const canProceedStep1 = file && preview && !loadingPreview
  const canProceedStep2 = config.name && config.metric_column && config.variant_column && config.control_variant

  return (
    <div style={{ maxWidth: "680px" }}>
      <div className="page-header">
        <h1>New Experiment</h1>
        <p>Configure your A/B test in three steps</p>
      </div>

      <div className="flex items-center gap-12 mb-16" style={{ marginBottom: "32px" }}>
        {[1, 2, 3].map(s => (
          <div key={s} className="flex items-center gap-12">
            <div style={{
              width: 32, height: 32, borderRadius: "50%", display: "flex",
              alignItems: "center", justifyContent: "center", fontWeight: 700, fontSize: 14,
              background: step > s ? "var(--success)" : step === s ? "var(--primary)" : "var(--surface2)",
              color: step >= s ? "#fff" : "var(--text-muted)",
              border: step === s ? "2px solid var(--primary)" : "2px solid transparent"
            }}>
              {step > s ? <Check size={16} /> : s}
            </div>
            <span style={{ fontSize: 13, color: step === s ? "var(--text)" : "var(--text-muted)", fontWeight: step === s ? 600 : 400 }}>
              {s === 1 ? "Upload Data" : s === 2 ? "Configure" : "Review"}
            </span>
            {s < 3 && <ChevronRight size={16} style={{ color: "var(--border)" }} />}
          </div>
        ))}
      </div>

      {step === 1 && (
        <div className="card">
          <h2>Upload your experiment data</h2>
          <p style={{ color: "var(--text-muted)", marginBottom: "24px", fontSize: "13px" }}>
            CSV file with one row per user. Must have a variant column and at least one metric column.
          </p>
          <label htmlFor="file-upload" style={{
            display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
            border: "2px dashed var(--border)", borderRadius: "12px", padding: "48px",
            cursor: "pointer", transition: "border-color 0.15s",
            borderColor: file ? "var(--success)" : "var(--border)"
          }}>
            <Upload size={32} style={{ marginBottom: "12px", color: file ? "var(--success)" : "var(--text-muted)" }} />
            <span style={{ fontWeight: 600, color: file ? "var(--success)" : "var(--text)" }}>
              {file ? file.name : "Click to upload CSV"}
            </span>
            <span style={{ fontSize: "12px", color: "var(--text-muted)", marginTop: "4px" }}>
              Max 100,000 rows
            </span>
            <input id="file-upload" type="file" accept=".csv" style={{ display: "none" }} onChange={handleFileChange} />
          </label>

          {loadingPreview && <p style={{ color: "var(--text-muted)", marginTop: "16px", textAlign: "center" }}>Analyzing file...</p>}
          {error && <p className="error mt-16">{error}</p>}

          {preview && (
            <div style={{ marginTop: "24px" }}>
              <p style={{ color: "var(--text-muted)", fontSize: "13px", marginBottom: "12px" }}>
                {preview.rows.toLocaleString()} rows · {preview.columns.length} columns detected
              </p>
              <div style={{ overflowX: "auto", borderRadius: "8px", border: "1px solid var(--border)" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "13px" }}>
                  <thead>
                    <tr style={{ background: "var(--surface2)" }}>
                      {preview.columns.map(c => (
                        <th key={c.name} style={{ padding: "10px 14px", textAlign: "left", color: "var(--text-muted)", fontWeight: 500, whiteSpace: "nowrap" }}>
                          {c.name}
                          {c.likely_binary_metric && <span className="badge badge-success" style={{ marginLeft: 6, fontSize: 10 }}>metric</span>}
                          {c.likely_metric && <span className="badge badge-info" style={{ marginLeft: 6, fontSize: 10 }}>metric</span>}
                          {c.likely_variant && <span className="badge badge-warning" style={{ marginLeft: 6, fontSize: 10 }}>variant</span>}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {preview.preview.map((row, i) => (
                      <tr key={i} style={{ borderTop: "1px solid var(--border)" }}>
                        {preview.columns.map(c => (
                          <td key={c.name} style={{ padding: "10px 14px", color: "var(--text)", whiteSpace: "nowrap" }}>
                            {String(row[c.name] ?? "")}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div style={{ marginTop: "24px", display: "flex", justifyContent: "flex-end" }}>
            <button className="btn btn-primary" disabled={!canProceedStep1} onClick={() => setStep(2)}>
              Continue <ChevronRight size={16} />
            </button>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="card">
          <h2>Configure your experiment</h2>

          <div className="form-group">
            <label>Experiment Name</label>
            <input
              value={config.name}
              onChange={e => setConfig(p => ({ ...p, name: e.target.value }))}
              placeholder="e.g. Checkout Button Color Test"
            />
          </div>

          <div className="form-group">
            <label>Description (optional)</label>
            <textarea
              value={config.description}
              onChange={e => setConfig(p => ({ ...p, description: e.target.value }))}
              placeholder="What are you testing and why?"
              rows={2}
              style={{ resize: "vertical" }}
            />
          </div>

          <div className="form-group">
            <label>Test Type</label>
            <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
              {TEST_TYPES.map(t => (
                <div
                  key={t.value}
                  onClick={() => setConfig(p => ({ ...p, test_type: t.value }))}
                  style={{
                    padding: "12px 16px", borderRadius: "8px", cursor: "pointer",
                    border: `1px solid ${config.test_type === t.value ? "var(--primary)" : "var(--border)"}`,
                    background: config.test_type === t.value ? "var(--primary-dim)" : "var(--surface2)",
                    transition: "all 0.15s"
                  }}
                >
                  <div style={{ fontWeight: 600, fontSize: "13px", color: config.test_type === t.value ? "var(--primary)" : "var(--text)" }}>
                    {t.label}
                  </div>
                  <div style={{ fontSize: "12px", color: "var(--text-muted)", marginTop: "2px" }}>{t.desc}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="grid-2">
            <div className="form-group">
              <label>Metric Column</label>
              <select value={config.metric_column} onChange={e => setConfig(p => ({ ...p, metric_column: e.target.value }))}>
                <option value="">Select column</option>
                {preview?.columns.map(c => <option key={c.name} value={c.name}>{c.name}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label>Variant Column</label>
              <select value={config.variant_column} onChange={e => setConfig(p => ({ ...p, variant_column: e.target.value, control_variant: "" }))}>
                <option value="">Select column</option>
                {preview?.columns.map(c => <option key={c.name} value={c.name}>{c.name}</option>)}
              </select>
            </div>
          </div>

          <div className="form-group">
            <label>Control Variant</label>
            <select value={config.control_variant} onChange={e => setConfig(p => ({ ...p, control_variant: e.target.value }))}>
              <option value="">Select control</option>
              {variantOptions.map(v => <option key={v} value={v}>{v}</option>)}
            </select>
          </div>

          <div className="grid-2">
            <div className="form-group">
              <label>Significance Level (α)</label>
              <select value={config.alpha} onChange={e => setConfig(p => ({ ...p, alpha: parseFloat(e.target.value) }))}>
                <option value={0.01}>0.01 (99% confidence)</option>
                <option value={0.05}>0.05 (95% confidence)</option>
                <option value={0.10}>0.10 (90% confidence)</option>
              </select>
            </div>
            <div className="form-group">
              <label>Statistical Power</label>
              <select value={config.power} onChange={e => setConfig(p => ({ ...p, power: parseFloat(e.target.value) }))}>
                <option value={0.70}>0.70</option>
                <option value={0.80}>0.80 (recommended)</option>
                <option value={0.90}>0.90</option>
                <option value={0.95}>0.95</option>
              </select>
            </div>
          </div>

          {error && <p className="error">{error}</p>}

          <div style={{ display: "flex", justifyContent: "space-between", marginTop: "8px" }}>
            <button className="btn btn-ghost" onClick={() => setStep(1)}>
              <ChevronLeft size={16} /> Back
            </button>
            <button className="btn btn-primary" disabled={!canProceedStep2} onClick={() => setStep(3)}>
              Continue <ChevronRight size={16} />
            </button>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="card">
          <h2>Review & Launch</h2>

          <div style={{ display: "flex", flexDirection: "column", gap: "12px", marginBottom: "24px" }}>
            {[
              ["Experiment Name", config.name],
              ["Test Type", TEST_TYPES.find(t => t.value === config.test_type)?.label],
              ["Dataset", `${file?.name} · ${preview?.rows.toLocaleString()} rows`],
              ["Metric Column", config.metric_column],
              ["Variant Column", config.variant_column],
              ["Control Variant", config.control_variant],
              ["Significance Level", `α = ${config.alpha}`],
              ["Statistical Power", config.power]
            ].map(([k, v]) => (
              <div key={k} style={{ display: "flex", justifyContent: "space-between", padding: "12px 0", borderBottom: "1px solid var(--border)" }}>
                <span style={{ color: "var(--text-muted)", fontSize: "13px" }}>{k}</span>
                <span style={{ fontWeight: 600, fontSize: "13px" }}>{v}</span>
              </div>
            ))}
          </div>

          {error && <p className="error mb-16">{error}</p>}

          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <button className="btn btn-ghost" onClick={() => setStep(2)}>
              <ChevronLeft size={16} /> Back
            </button>
            <button className="btn btn-primary" disabled={submitting} onClick={handleSubmit}>
              {submitting ? "Creating..." : "Launch Experiment"}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}