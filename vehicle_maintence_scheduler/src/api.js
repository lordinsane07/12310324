const axios = require("axios");
const { Log } = require("../../logging_middleware/src");

const BASE = "http://4.224.186.213/evaluation-service";

async function fetchDepots(token) {
  await Log("backend", "info", "service", "fetching depots", token);
  try {
    let res = await axios.get(`${BASE}/depots`, {
      headers: { Authorization: `Bearer ${token}` },
      timeout: 10000,
    });
    let depots = res.data.depots;
    await Log("backend", "info", "service", `got ${depots.length} depots`, token);
    return depots;
  } catch (e) {
    await Log("backend", "error", "service", `depots fetch failed: ${e.message}`, token);
    throw e;
  }
}

async function fetchVehicles(token) {
  try {
    let res = await axios.get(`${BASE}/vehicles`, {
      headers: { Authorization: `Bearer ${token}` },
      timeout: 10000,
    });
    await Log("backend", "info", "service", `got ${res.data.vehicles.length} vehicles`, token);
    return res.data.vehicles;
  } catch (e) {
    await Log("backend", "error", "service", `vehicles fetch failed: ${e.message}`, token);
    throw e;
  }
}

module.exports = { fetchDepots, fetchVehicles };
