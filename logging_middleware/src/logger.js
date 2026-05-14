const axios = require("axios");

const LOG_URL = "http://4.224.186.213/evaluation-service/logs";

async function Log(stack, level, pkg, message, token) {
  try {
    await axios.post(LOG_URL, { stack, level, package: pkg, message }, {
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      timeout: 5000,
    });
  } catch (e) {
    // dont let logging break anything
  }
}

module.exports = { Log };
