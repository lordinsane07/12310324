const { Log } = require("../../logging_middleware/src");

// 0/1 knapsack dp
async function scheduleVehicles(depot, vehicles, token) {
  let n = vehicles.length;
  let W = depot.MechanicHours;

  // dp[i][w] = best impact with first i vehicles and w hours
  let dp = Array.from({ length: n + 1 }, () => new Array(W + 1).fill(0));

  for (let i = 1; i <= n; i++) {
    let d = vehicles[i - 1].Duration;
    let imp = vehicles[i - 1].Impact;
    for (let w = 0; w <= W; w++) {
      dp[i][w] = d > w ? dp[i - 1][w] : Math.max(dp[i - 1][w], dp[i - 1][w - d] + imp);
    }
  }

  // backtrack
  let picked = [];
  let rem = W;
  for (let i = n; i > 0; i--) {
    if (dp[i][rem] !== dp[i - 1][rem]) {
      picked.push(vehicles[i - 1]);
      rem -= vehicles[i - 1].Duration;
    }
  }

  let totalDur = picked.reduce((s, v) => s + v.Duration, 0);
  let totalImp = picked.reduce((s, v) => s + v.Impact, 0);

  await Log("backend", "info", "service", `depot ${depot.ID}: ${picked.length} picked, impact=${totalImp}, ${totalDur}/${W}h`, token);

  return { depotID: depot.ID, budget: W, selected: picked, totalDur, totalImp };
}

module.exports = { scheduleVehicles };
