import { useEffect, useState } from "react"
import { useParams, useNavigate } from "react-router-dom"
import { getExperiment, runAnalysis } from "../api"
import { ArrowLeft, TrendingUp, TrendingDown, Minus, PlayCircle } from "lucide-react"
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, ReferenceLine, BarChart, Bar, Cell
} from "recharts"

export default function Results() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [exp, setExp] = useState(null)
  const [loading, setLoading] = useState(true)
  const [running, setRunning] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    const fetch = async () => {
      try {
        const res = await getExperiment(id)
        setExp(res.data)
      } catch {
        setError("Could not load experiment")
      } finally {
        setLoading(false)
      }
    }
    fetch()
  }, [id])

  const handleRun = async () => {
    setRunning(true)
    try {
      await runAnalysis(id)
      const res = await getExperiment(id)
      setExp(res.data)
    } catch {
      setError("Analysis failed")
    } finally {
      setRunning(false)
    }
  }

  if (loading) return <div className="empty-state">Loading...</div>
  if (error) return <div className="empty-state error">{error}</div>
  if (!exp) return null

  const results = exp.results
  const hasResults = !!results

  return (
    <div>
      <div className="page-header flex justify-between items-center">
        <div>
          <button
            className="btn btn-ghost"
            style={{ marginBottom: "12px", padding: "6px 12px", fontSize: "13px" }}
            onClick={() => navigate("/")}
          >
            <ArrowLeft size={14} /> Back
          </button>
          <h1>{exp.name}</h1>
          <p style={{ color: "var(--text-muted)" }}>
            {exp.test_type} · α = {exp.alpha} · power = {exp.power}
            {exp.description && ` · ${exp.description}`}
          </p>
        </div>
        {!hasResults && (
          <button className="btn btn-primary" onClick={handleRun} disabled={running}>
            <PlayCircle size={16} />
            {running ? "Running..." : "Run Analysis"}
          </button>
        )}
      </div>

      {!hasResults ? (
        <div className="card empty-state">
          <p>No results yet. Run the analysis to see statistical outcomes.</p>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
          <SampleSizeCards results={results} />
          <PairwiseResults results={results} alpha={exp.alpha} />
          {results.sequential && <SequentialPlot results={results} />}
          {results.power_analysis && <PowerCurve results={results} />}
        </div>
      )}
    </div>
  )
}

function SampleSizeCards({ results }) {
  const variants = Object.entries(results.per_variant || {})
  return (
    <div>
      <h2>Sample Summary</h2>
      <div style={{ display: "flex", gap: "16px", flexWrap: "wrap" }}>
        {variants.map(([name, data]) => (
          <div key={name} className="stat-card" style={{ flex: "1", minWidth: "160px" }}>
            <div className="label">{name}</div>
            <div className="value">{data.n.toLocaleString()}</div>
            <div className="sub">
              {results.is_proportion
                ? `${(data.mean * 100).toFixed(2)}% conversion`
                : `mean ${data.mean.toFixed(4)}`}
            </div>
          </div>
        ))}
        <div className="stat-card" style={{ flex: "1", minWidth: "160px" }}>
          <div className="label">Total</div>
          <div className="value">{results.n_total.toLocaleString()}</div>
          <div className="sub">observations</div>
        </div>
      </div>
    </div>
  )
}

function PairwiseResults({ results, alpha }) {
  const pairwise = results.pairwise || []
  if (pairwise.length === 0) return null

  return (
    <div>
      <h2>Statistical Results</h2>
      <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
        {pairwise.map((p, i) => {
          const sig = p.significant_corrected ?? p.significant
          const lift = p.relative_lift
          const pval = p.p_value_corrected ?? p.p_value
          const Icon = lift > 0 ? TrendingUp : lift < 0 ? TrendingDown : Minus
          const liftColor = sig ? (lift > 0 ? "var(--success)" : "var(--danger)") : "var(--text-muted)"

          return (
            <div key={i} className="card">
              <div className="flex justify-between items-center" style={{ marginBottom: "20px" }}>
                <div>
                  <h3 style={{ marginBottom: "4px" }}>
                    {p.treatment} vs {p.control}
                  </h3>
                  <span style={{ fontSize: "12px", color: "var(--text-muted)" }}>
                    {p.test.replace(/_/g, " ")}
                  </span>
                </div>
                <span className={`badge ${sig ? "badge-success" : "badge-muted"}`}>
                  {sig ? "Significant" : "Not Significant"}
                </span>
              </div>

              <div className="grid-3" style={{ marginBottom: "20px" }}>
                <div className="stat-card">
                  <div className="label">Relative Lift</div>
                  <div className="value flex items-center gap-12" style={{ color: liftColor, fontSize: "22px" }}>
                    <Icon size={20} />
                    {(lift * 100).toFixed(2)}%
                  </div>
                </div>
                <div className="stat-card">
                  <div className="label">P-Value</div>
                  <div className="value" style={{ fontSize: "22px", color: pval < alpha ? "var(--success)" : "var(--text)" }}>
                    {pval < 0.001 ? "< 0.001" : pval.toFixed(4)}
                  </div>
                  <div className="sub">threshold α = {alpha}</div>
                </div>
                <div className="stat-card">
                  <div className="label">Absolute Lift</div>
                  <div className="value" style={{ fontSize: "22px" }}>
                    {results.is_proportion
                      ? `${(p.absolute_lift * 100).toFixed(3)} pp`
                      : p.absolute_lift.toFixed(4)}
                  </div>
                </div>
              </div>

              <UpliftChart p={p} results={results} />

              <div style={{ marginTop: "16px", padding: "12px 16px", background: "var(--surface2)", borderRadius: "8px" }}>
                <p style={{ fontSize: "13px", color: "var(--text-muted)" }}>
                  95% Confidence Interval:{" "}
                  <strong style={{ color: "var(--text)" }}>
                    [{results.is_proportion
                      ? `${(p.ci_lower * 100).toFixed(3)}pp, ${(p.ci_upper * 100).toFixed(3)}pp`
                      : `${p.ci_lower.toFixed(4)}, ${p.ci_upper.toFixed(4)}`}]
                  </strong>
                  {p.ci_lower > 0
                    ? " — entire interval above zero, strong positive signal"
                    : p.ci_upper < 0
                    ? " — entire interval below zero, strong negative signal"
                    : " — interval crosses zero, effect is uncertain"}
                </p>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function UpliftChart({ p, results }) {
  const control = results.per_variant?.[p.control]
  const treatment = results.per_variant?.[p.treatment]
  if (!control || !treatment) return null

  const data = [
    { name: p.control, value: results.is_proportion ? control.mean * 100 : control.mean, fill: "var(--text-muted)" },
    { name: p.treatment, value: results.is_proportion ? treatment.mean * 100 : treatment.mean, fill: "var(--primary)" }
  ]

  return (
    <ResponsiveContainer width="100%" height={180}>
      <BarChart data={data} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
        <XAxis dataKey="name" tick={{ fill: "var(--text-muted)", fontSize: 12 }} axisLine={false} tickLine={false} />
        <YAxis tick={{ fill: "var(--text-muted)", fontSize: 12 }} axisLine={false} tickLine={false} width={48} />
        <Tooltip
          contentStyle={{ background: "var(--surface2)", border: "1px solid var(--border)", borderRadius: "8px" }}
          labelStyle={{ color: "var(--text)" }}
          formatter={v => [results.is_proportion ? `${v.toFixed(3)}%` : v.toFixed(4), "Value"]}
        />
        <Bar dataKey="value" radius={[6, 6, 0, 0]}>
          {data.map((entry, i) => <Cell key={i} fill={entry.fill} />)}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  )
}

function SequentialPlot({ results }) {
  const seq = results.sequential
  if (!seq?.trajectory) return null

  return (
    <div className="card">
      <h2>Sequential Test Trajectory</h2>
      <p style={{ color: "var(--text-muted)", fontSize: "13px", marginBottom: "20px" }}>
        {seq.stopped_early
          ? `Stopped early at observation ${seq.stop_n} — ${seq.final_decision === "reject_null" ? "effect detected" : "no effect"}`
          : `Ran full sample of ${seq.total_n} observations — ${seq.final_decision}`}
      </p>
      <ResponsiveContainer width="100%" height={260}>
        <LineChart data={seq.trajectory} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
          <XAxis dataKey="n" tick={{ fill: "var(--text-muted)", fontSize: 11 }} axisLine={false} tickLine={false} label={{ value: "Observations", position: "insideBottom", offset: -4, fill: "var(--text-muted)", fontSize: 12 }} />
          <YAxis tick={{ fill: "var(--text-muted)", fontSize: 11 }} axisLine={false} tickLine={false} />
          <Tooltip
            contentStyle={{ background: "var(--surface2)", border: "1px solid var(--border)", borderRadius: "8px" }}
            labelStyle={{ color: "var(--text)" }}
            formatter={(v, n) => [v.toFixed(4), n === "llr" ? "Log Likelihood Ratio" : n]}
          />
          <ReferenceLine y={seq.boundary_upper} stroke="var(--success)" strokeDasharray="6 3" label={{ value: "Reject H₀", fill: "var(--success)", fontSize: 11 }} />
          <ReferenceLine y={seq.boundary_lower} stroke="var(--danger)" strokeDasharray="6 3" label={{ value: "Accept H₀", fill: "var(--danger)", fontSize: 11 }} />
          <ReferenceLine y={0} stroke="var(--border)" />
          <Line type="monotone" dataKey="llr" stroke="var(--primary)" strokeWidth={2} dot={false} name="llr" />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}

function PowerCurve({ results }) {
  const pa = results.power_analysis
  if (!pa?.power_curve) return null

  return (
    <div className="card">
      <div className="flex justify-between items-center" style={{ marginBottom: "8px" }}>
        <h2 style={{ marginBottom: 0 }}>Power Analysis</h2>
        <div className="flex items-center gap-12" style={{ gap: "24px" }}>
          <div className="stat-card" style={{ padding: "10px 16px", textAlign: "center" }}>
            <div className="label">Required per variant</div>
            <div style={{ fontWeight: 700, fontSize: "18px" }}>{pa.n_per_variant.toLocaleString()}</div>
          </div>
          <div className="stat-card" style={{ padding: "10px 16px", textAlign: "center" }}>
            <div className="label">Effect size</div>
            <div style={{ fontWeight: 700, fontSize: "18px" }}>{pa.effect_size}</div>
          </div>
        </div>
      </div>
      <p style={{ color: "var(--text-muted)", fontSize: "13px", marginBottom: "20px" }}>
        Sample size required vs minimum detectable effect. Smaller effects need more data.
      </p>
      <ResponsiveContainer width="100%" height={220}>
        <LineChart data={pa.power_curve} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
          <XAxis dataKey="mde" tick={{ fill: "var(--text-muted)", fontSize: 11 }} axisLine={false} tickLine={false}
            tickFormatter={v => results.is_proportion ? `${(v * 100).toFixed(1)}pp` : v.toFixed(2)}
            label={{ value: "MDE", position: "insideBottom", offset: -4, fill: "var(--text-muted)", fontSize: 12 }} />
          <YAxis tick={{ fill: "var(--text-muted)", fontSize: 11 }} axisLine={false} tickLine={false} width={60}
            tickFormatter={v => v >= 1000 ? `${(v / 1000).toFixed(0)}k` : v} />
          <Tooltip
            contentStyle={{ background: "var(--surface2)", border: "1px solid var(--border)", borderRadius: "8px" }}
            labelStyle={{ color: "var(--text)" }}
            formatter={(v) => [v.toLocaleString(), "Sample size per variant"]}
            labelFormatter={v => results.is_proportion ? `MDE: ${(v * 100).toFixed(2)}pp` : `MDE: ${v}`}
          />
          <Line type="monotone" dataKey="sample_size" stroke="var(--primary)" strokeWidth={2} dot={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}