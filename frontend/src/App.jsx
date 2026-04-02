import { BrowserRouter, Routes, Route, NavLink } from "react-router-dom"
import { FlaskConical, LayoutDashboard, PlusCircle } from "lucide-react"
import Dashboard from "./pages/Dashboard"
import NewExperiment from "./pages/NewExperiment"
import Results from "./pages/Results"
import "./App.css"

function App() {
  return (
    <BrowserRouter>
      <div className="app">
        <nav className="sidebar">
          <div className="sidebar-brand">
            <FlaskConical size={24} />
            <span>ExpLab</span>
          </div>
          <NavLink to="/" end className={({ isActive }) => isActive ? "nav-link active" : "nav-link"}>
            <LayoutDashboard size={18} />
            Dashboard
          </NavLink>
          <NavLink to="/new" className={({ isActive }) => isActive ? "nav-link active" : "nav-link"}>
            <PlusCircle size={18} />
            New Experiment
          </NavLink>
        </nav>
        <main className="main-content">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/new" element={<NewExperiment />} />
            <Route path="/results/:id" element={<Results />} />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  )
}

export default App