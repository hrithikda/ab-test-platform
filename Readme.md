# A/B Test & Experimentation Platform

End-to-end experimentation framework covering test design, power analysis, statistical inference, and sequential monitoring. Built to reflect how growth and data science teams at companies like Airbnb, Stripe, and Rippling operationalize experimentation at scale.

## Architecture
```
┌─────────────────────────────────────────────────────────┐
│                     React Frontend                       │
│  Dashboard │ Experiment Wizard │ Results & Visualizations│
└─────────────────────┬───────────────────────────────────┘
                      │ REST (Axios)
┌─────────────────────▼───────────────────────────────────┐
│                   FastAPI Backend                        │
│                                                          │
│  /experiments    /stats/run    /stats/power   /upload    │
│                                                          │
│  ┌─────────────────────────────────────────────────┐    │
│  │              Statistical Engine                  │    │
│  │                                                  │    │
│  │  hypothesis_tests.py   power_analysis.py         │    │
│  │  sequential.py                                   │    │
│  └─────────────────────────────────────────────────┘    │
└─────────────────────┬───────────────────────────────────┘
                      │ SQLAlchemy ORM
┌─────────────────────▼───────────────────────────────────┐
│                  PostgreSQL 15                           │
│         experiments table (JSON results column)         │
└─────────────────────────────────────────────────────────┘
```

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React 18, Vite, React Router v6, Recharts, Axios |
| Backend | Python 3.11, FastAPI 0.111, Uvicorn |
| Database | PostgreSQL 15, SQLAlchemy 2.0, psycopg2 |
| Statistics | SciPy 1.14, statsmodels 0.14, NumPy 2.1, pandas 2.2 |
| Infrastructure | Docker, Docker Compose |

## Statistical Methods

### Proportions Test
Two-proportion z-test for binary metrics (conversion, CTR). Uses pooled standard error under H₀ and unpooled SE for the confidence interval post-test. Null hypothesis is that the two population proportions are equal.
```
z = (p̂₁ - p̂₂) / sqrt(p̂(1-p̂)(1/n₁ + 1/n₂))
```

### Continuous Metrics Test
Welch t-test (unequal variance) for numeric metrics like revenue or session duration. Explicitly does not assume σ₁ = σ₂, which is almost never true in practice. Degrees of freedom computed via Welch-Satterthwaite approximation.

### Multivariant (A/B/n)
Two-stage approach. Omnibus test first: chi-squared for proportions, one-way ANOVA for continuous metrics. Then pairwise comparisons between control and each treatment with Holm-Bonferroni correction to control family-wise error rate (FWER).

Without correction, running k pairwise tests at α each yields a FWER of 1 - (1-α)^k. At α=0.05 with 3 comparisons that is ~14%. Holm-Bonferroni sorts p-values and applies sequentially tightening thresholds without being as conservative as full Bonferroni.

### Sequential Testing (SPRT)
Wald's Sequential Probability Ratio Test. Computes the log likelihood ratio at each observation and compares against two boundaries derived from the Type I (α) and Type II (β) error rates:
```
A = (1 - β) / α        upper boundary → reject H₀
B = β / (1 - α)        lower boundary → accept H₀
```

The cumulative LLR is plotted against both boundaries in real time. When the LLR crosses A, there is sufficient evidence to declare a winner. When it crosses B, there is sufficient evidence of no effect. This is the statistically valid way to monitor experiments continuously without inflating false positives from repeated peeking.

### Power Analysis
Pre-experiment sample size calculation using the standard formula for a two-sided test:
```
n = ((z_α/2 + z_β) / effect_size)²
```

Where effect size is Cohen's h for proportions and Cohen's d for continuous metrics. Returns the full power curve across a range of MDE values so teams can make informed tradeoffs between sensitivity and sample size requirements.

## Project Structure
```
ab-test-platform/
├── backend/
│   ├── main.py                  # FastAPI app, CORS, lifespan
│   ├── db.py                    # SQLAlchemy models, session factory
│   ├── engine/
│   │   ├── __init__.py
│   │   ├── hypothesis_tests.py  # z-test, Welch t-test, ANOVA + Holm-Bonferroni
│   │   ├── power_analysis.py    # sample size calculator, power curves
│   │   └── sequential.py        # SPRT with trajectory output
│   ├── routers/
│   │   ├── experiments.py       # CRUD, CSV ingestion, JSON storage
│   │   ├── stats.py             # test dispatch, auto metric detection
│   │   └── upload.py            # preview, column inference, validation
│   └── requirements.txt
├── frontend/
│   └── src/
│       ├── pages/
│       │   ├── Dashboard.jsx    # experiment list, status, run/delete
│       │   ├── NewExperiment.jsx # 3-step wizard, file upload, auto-detect
│       │   └── Results.jsx      # stat cards, bar chart, CI, SPRT plot, power curve
│       ├── api.js               # axios client, all API calls
│       └── App.jsx              # router, sidebar layout
├── data/
│   └── sample_experiment.csv   # 5000 rows, 3 variants, synthetic lift signals
├── generate_sample_data.py
└── docker-compose.yml
```

## Running Locally

**Prerequisites:** Python 3.11, Node.js 18+, PostgreSQL 15

**Backend**
```bash
cd backend
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

**Frontend**
```bash
cd frontend
npm install
npm run dev
```

**With Docker**
```bash
docker-compose up
```

App runs at `http://localhost:5173`. API docs at `http://localhost:8000/docs`.

## API Reference

| Method | Endpoint | Description |
|---|---|---|
| GET | /experiments | List all experiments ordered by created_at desc |
| POST | /experiments | Create experiment, ingest CSV, store up to 5000 rows as JSON |
| GET | /experiments/{id} | Fetch experiment with full results blob |
| DELETE | /experiments/{id} | Hard delete experiment and results |
| POST | /stats/run/{id} | Dispatch correct test, auto-detect metric type, persist results |
| GET | /stats/results/{id} | Fetch previously computed results |
| POST | /stats/power | Standalone power analysis, returns n and power curve |
| POST | /upload/preview | Parse CSV, infer column types, return 5-row preview |
| POST | /upload/validate | Validate column config, return errors and warnings |

## Key Design Decisions

**Welch over Student t-test:** `equal_var=False` in scipy. Real experiment groups rarely have equal variance. Using Student t-test when variances differ produces anti-conservative p-values.

**JSON column for experiment data:** Storing uploaded rows in PostgreSQL JSON avoids a separate file store (S3) and keeps the architecture self-contained. Capped at 5000 rows per experiment. Tradeoff is no SQL-level querying inside the data, which is acceptable here since all analysis runs in Python.

**UUID primary keys:** Avoids leaking row counts through sequential integer IDs. Better for distributed systems if the platform ever scales horizontally.

**Auto metric type detection:** The stats router infers whether a metric is binary by checking if all unique values are in `{0, 1, 0.0, 1.0}`. This drives test selection automatically without requiring explicit user input, reducing misconfiguration.

**Post-hoc power analysis:** Power analysis runs after the test using the control group's observed mean and std, not just the pre-specified values. This tells you whether the experiment was adequately powered given the data actually collected.

## Sample Data

Synthetic dataset with 5,000 rows, 3 variants, and realistic lift signals:
```bash
python generate_sample_data.py
```

| Variant | Conversion | Avg Revenue | Avg Session |
|---|---|---|---|
| control | 12.0% | $48.00 | 3.8 min |
| treatment_a | 15.0% | $54.50 | 4.1 min |
| treatment_b | 13.0% | $50.20 | 3.9 min |