import axios from "axios"

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "http://localhost:8000",
  timeout: 30000
})

export const getExperiments = () => api.get("/experiments")
export const getExperiment = (id) => api.get(`/experiments/${id}`)
export const deleteExperiment = (id) => api.delete(`/experiments/${id}`)
export const runAnalysis = (id) => api.post(`/stats/run/${id}`)
export const getResults = (id) => api.get(`/stats/results/${id}`)
export const runPowerAnalysis = (data) => api.post("/stats/power", data)

export const previewCSV = (file) => {
  const form = new FormData()
  form.append("file", file)
  return api.post("/upload/preview", form)
}

export const createExperiment = (data, file) => {
  const form = new FormData()
  Object.entries(data).forEach(([k, v]) => form.append(k, v))
  form.append("file", file)
  return api.post("/experiments", form)
}

export default api