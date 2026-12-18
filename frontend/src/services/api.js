import axios from "axios";

const rawApiUrl = (import.meta.env.VITE_API_URL || "").trim().replace(/\/+$/, "");
const API_BASE_URL = rawApiUrl || (import.meta.env.DEV ? "http://127.0.0.1:8000" : "");

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  headers: {
    "Content-Type": "application/json",
  },
});

apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem("agriflow_token");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const reqUrl = error.config?.url || "";
    if (status === 401 && !reqUrl.includes("/api/auth/login") && !reqUrl.includes("/api/auth/register")) {
      window.dispatchEvent(new CustomEvent("agriflow:unauthorized"));
    }
    return Promise.reject(error);
  }
);

export function extractErrorMessage(err) {
  if (!err.response) {
    if (!API_BASE_URL) {
      return "Backend API URL is not configured. Set VITE_API_URL in your deployment environment.";
    }
    return `Cannot connect to AgriFlow backend API (${API_BASE_URL}). Ensure the backend service is running and CORS is configured.`;
  }
  const detail = err.response.data?.detail;
  if (Array.isArray(detail)) {
    return detail.map((d) => d.msg || JSON.stringify(d)).join("; ");
  }
  return detail || err.message || "An unexpected server error occurred.";
}

export const api = {
  // Health & Dashboard
  health: () => apiClient.get("/api/health").then((r) => r.data),
  getDashboardOverview: () => apiClient.get("/api/dashboard/overview").then((r) => r.data),
  getActivities: (limit = 50) => apiClient.get(`/api/dashboard/activities?limit=${limit}`).then((r) => r.data),

  // Auth & Users
  login: (data) => apiClient.post("/api/auth/login", data).then((r) => r.data),
  register: (data) => apiClient.post("/api/auth/register", data).then((r) => r.data),
  getMe: () => apiClient.get("/api/auth/me").then((r) => r.data),
  getUsers: () => apiClient.get("/api/auth/users").then((r) => r.data),
  updateUser: (id, data) => apiClient.patch(`/api/auth/users/${id}`, data).then((r) => r.data),

  // Farmers
  getFarmers: (params = {}) => apiClient.get("/api/farmers", { params }).then((r) => r.data),
  getMyFarmerProfile: () => apiClient.get("/api/farmers/me").then((r) => r.data),
  getFarmerProfile: (id) => apiClient.get(`/api/farmers/${id}/profile`).then((r) => r.data),
  createFarmer: (data) => apiClient.post("/api/farmers", data).then((r) => r.data),
  updateFarmer: (id, data) => apiClient.put(`/api/farmers/${id}`, data).then((r) => r.data),
  deleteFarmer: (id) => apiClient.delete(`/api/farmers/${id}`).then((r) => r.data),

  // Crops & Harvest Intelligence
  getCrops: () => apiClient.get("/api/crops").then((r) => r.data),
  createCrop: (data) => apiClient.post("/api/crops", data).then((r) => r.data),
  deleteCrop: (id) => apiClient.delete(`/api/crops/${id}`).then((r) => r.data),
  getHarvestIntelligence: () => apiClient.get("/api/harvests/intelligence").then((r) => r.data),
  getHarvestRecords: () => apiClient.get("/api/harvests/records").then((r) => r.data),
  createHarvestRecord: (data) => apiClient.post("/api/harvests/records", data).then((r) => r.data),

  // Inventory & Quality
  getInventory: () => apiClient.get("/api/inventory").then((r) => r.data),
  createInventory: (data) => apiClient.post("/api/inventory", data).then((r) => r.data),
  deleteInventory: (id) => apiClient.delete(`/api/inventory/${id}`).then((r) => r.data),
  getQualityAssessments: () => apiClient.get("/api/quality/assessments").then((r) => r.data),
  evaluateQuality: (data) => apiClient.post("/api/quality/evaluate", data).then((r) => r.data),

  // Buyers & Market Matching
  getBuyers: () => apiClient.get("/api/buyers").then((r) => r.data),
  createBuyer: (data) => apiClient.post("/api/buyers", data).then((r) => r.data),
  getBuyerRequests: (params = {}) => apiClient.get("/api/buyers/requests", { params }).then((r) => r.data),
  createBuyerRequest: (data) => apiClient.post("/api/buyers/requests", data).then((r) => r.data),
  cancelBuyerRequest: (id) => apiClient.patch(`/api/buyers/requests/${id}/cancel`).then((r) => r.data),
  getMatchesForInventory: (invId, refresh = true) =>
    apiClient.get(`/api/matching/inventory/${invId}?refresh=${refresh}`).then((r) => r.data),
  getMyBuyerMatches: () => apiClient.get("/api/matching/my-buyer-matches").then((r) => r.data),
  actOnMatch: (matchId, data) => apiClient.post(`/api/matching/${matchId}/action`, data).then((r) => r.data),

  // Storage
  getStorageFacilities: () => apiClient.get("/api/storage/facilities").then((r) => r.data),
  createStorageFacility: (data) => apiClient.post("/api/storage/facilities", data).then((r) => r.data),
  updateStorageCapacity: (id, data) => apiClient.patch(`/api/storage/facilities/${id}/capacity`, data).then((r) => r.data),
  getStorageAllocations: () => apiClient.get("/api/storage/allocations").then((r) => r.data),
  assignStorage: (data) => apiClient.post("/api/storage/assign", data).then((r) => r.data),
  recommendStorage: (invId) => apiClient.get(`/api/storage/recommend/${invId}`).then((r) => r.data),

  // Vehicles & Logistics
  getVehicles: () => apiClient.get("/api/vehicles").then((r) => r.data),
  createVehicle: (data) => apiClient.post("/api/vehicles", data).then((r) => r.data),
  updateVehicleAvailability: (id, availability_status) =>
    apiClient.patch(`/api/vehicles/${id}/availability?availability_status=${availability_status}`).then((r) => r.data),
  getLogisticsRoutes: () => apiClient.get("/api/logistics/routes").then((r) => r.data),
  getDeliveryAssignments: () => apiClient.get("/api/logistics/assignments").then((r) => r.data),
  recommendVehicles: (params) => apiClient.get("/api/logistics/recommend", { params }).then((r) => r.data),
  planDelivery: (data) => apiClient.post("/api/logistics/plan", data).then((r) => r.data),
  disruptAssignment: (id, reason) =>
    apiClient.post(`/api/logistics/assignments/${id}/disrupt?reason=${encodeURIComponent(reason || "Breakdown")}`).then((r) => r.data),
  completeDelivery: (id) => apiClient.patch(`/api/logistics/assignments/${id}/complete`).then((r) => r.data),

  // AI Decisions, Disruptions & Demo
  getDecisions: () => apiClient.get("/api/decisions").then((r) => r.data),
  orchestrateDecision: (invId) => apiClient.post(`/api/decisions/orchestrate/${invId}`).then((r) => r.data),
  approveDecision: (id, data) => apiClient.post(`/api/decisions/${id}/approve`, data).then((r) => r.data),
  getDisruptionEvents: () => apiClient.get("/api/disruptions/events").then((r) => r.data),
  simulateDisruption: (data) => apiClient.post("/api/disruptions/simulate", data).then((r) => r.data),
  runTomatoDemo: () => apiClient.post("/api/demo/run-tomato-scenario").then((r) => r.data),
  simulateDemoBuyerCancellation: () => apiClient.post("/api/demo/simulate-buyer-cancellation").then((r) => r.data),
  simulateDemoVehicleUnavailability: () => apiClient.post("/api/demo/simulate-vehicle-unavailability").then((r) => r.data),
};
