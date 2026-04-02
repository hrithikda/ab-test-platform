import { useEffect, useState } from "react"
import { useNavigate } from "react-router-dom"
import { getExperiments, deleteExperiment, runAnalysis } from "../api"
import { FlaskConical, Trash2, PlayCircle, BarChart2 } from "lucide-react"

export default function Dashboard() {
  const [experiments, setExperiments] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [running, setRunning] = useState({})
  const navigate = useNavigate()

  const fetchExperiments = async () => {
    try {
      const res = await getExperiments()
      setExperiments(res.data)
    } catch (e) {
      setError("Could not load experiments")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchExperiments()
  }, [])

  const handleDelete = async (id) => {
    if (!confirm("Delete this experiment?")) return
    await deleteExperiment(id)
    setExperiments(prev => prev.filter(e => e.id !== id))
  }

  const handleRun = async (id) => {
    setRunning(prev => ({ ...prev, [id]: true }))
    try {
      await runAnalysis(id)
      await fetchExperiments()
      navigate(`/results/${id}`)
    } catch (e) {
      alert("Analysis failed. Check your data configuration.")
    } finally {
      setRunning(prev => ({ ...prev, [id]: false }))
    }
  }

  const statusBadge = (exp) => {
    if (exp.has_results) return <span className="badge badge-success">Completed</span>
    if (exp.status === "running") return <span className="badge badge-warning">Running</span>
    return <span className="badge badge-muted">Draft</span>
  }

  const testTypeLabel = {
    proportions: "Proportions",
    continuous: "Continuous",
    multivariant: "Multivariant",
    sequential: "Sequential"
  }

  if (loading) return <div className="empty-state">Loading experiments...</div>
  if (error) return <div className="empty-state error">{error}</div>

  return (
    <div>
      <div className="page-header flex justify-between items-center">
        <div>
          <h1>Experiments</h1>
          <p>All your A/B tests in one place</p>
        </div>
        <button className="btn btn-primary" onClick={() => navigate("/new")}>
          + New Experiment
        </button>
      </div>

      {experiments.length === 0 ? (
        <div className="empty-state card">
          <FlaskConical size={40} style={{ margin: "0 auto 12px", opacity: 0.4 }} />
          <p>No experiments yet. Create your first one.</p>
          <button className="btn btn-primary mt-16" onClick={() => navigate("/new")}>
            + New Experiment
          </button>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          {experiments.map(exp => (
            <div key={exp.id} className="card" style={{ display: "flex", alignItems: "center", gap: "16px" }}>
              <div style={{ flex: 1 }}>
                <div className="flex items-center gap-12" style={{ marginBottom: "6px" }}>
                  <h3>{exp.name}</h3>
                  {statusBadge(exp)}
                  <span className="badge badge-info">{testTypeLabel[exp.test_type]}</span>
                </div>
                {exp.description && (
                  <p style={{ color: "var(--text-muted)", fontSize: "13px", marginBottom: "6px" }}>
                    {exp.description}
                  </p>
                )}
                <p style={{ color: "var(--text-muted)", fontSize: "12px" }}>
                  Metric: <strong style={{ color: "var(--text)" }}>{exp.metric_column}</strong>
                  &nbsp;&nbsp;·&nbsp;&nbsp;
                  Control: <strong style={{ color: "var(--text)" }}>{exp.control_variant}</strong>
                  &nbsp;&nbsp;·&nbsp;&nbsp;
                  α = {exp.alpha}
                  &nbsp;&nbsp;·&nbsp;&nbsp;
                  Created {new Date(exp.created_at).toLocaleDateString()}
                </p>
              </div>
              <div className="flex items-center gap-12">
                {exp.has_results ? (
                  <button className="btn btn-ghost" onClick={() => navigate(`/results/${exp.id}`)}>
                    <BarChart2 size={16} /> View Results
                  </button>
                ) : (
                  <button
                    className="btn btn-primary"
                    onClick={() => handleRun(exp.id)}
                    disabled={running[exp.id]}
                  >
                    <PlayCircle size={16} />
                    {running[exp.id] ? "Running..." : "Run Analysis"}
                  </button>
                )}
                <button className="btn btn-danger" onClick={() => handleDelete(exp.id)}>
                  <Trash2 size={16} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}