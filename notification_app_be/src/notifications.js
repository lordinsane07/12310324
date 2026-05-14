const axios = require("axios");
const { Log } = require("../../logging_middleware/src");
const { MinHeap } = require("./priorityQueue");

const BASE = "http://4.224.186.213/evaluation-service";

const WEIGHTS = { Placement: 3000, Result: 2000, Event: 1000 };

function score(n) {
  let age = (Date.now() - new Date(n.Timestamp).getTime()) / 60000;
  let recency = Math.max(0, 1000 - age);
  return { ...n, score: (WEIGHTS[n.Type] || 0) + recency };
}

async function getTopN(token, n = 10) {
  try {
    let res = await axios.get(`${BASE}/notifications`, {
      headers: { Authorization: `Bearer ${token}` },
      timeout: 10000,
    });
    let notifs = res.data.notifications;
    await Log("backend", "info", "service", `scoring ${notifs.length} notifications`, token);

    let heap = new MinHeap(n);
    for (let item of notifs) heap.push(score(item));

    return heap.sorted();
  } catch (e) {
    await Log("backend", "error", "service", `notifications failed: ${e.message}`, token);
    throw e;
  }
}

module.exports = { getTopN };
