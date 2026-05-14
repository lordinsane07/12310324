const { fetchDepots, fetchVehicles } = require("./api");
const { scheduleVehicles } = require("./scheduler");
const { Log } = require("../../logging_middleware/src");
const fs = require("fs");

// quick env loader
try {
  let raw = fs.readFileSync(__dirname + "/../../.env", "utf8");
  raw.split("\n").forEach(l => {
    let [k, ...v] = l.split("=");
    if (k) process.env[k.trim()] = v.join("=").trim();
  });
} catch(e) {}

const TOKEN = process.env.AUTH_TOKEN;

async function main() {
  await Log("backend", "info", "service", "scheduler starting", TOKEN);

  try {
    let [depots, vehicles] = await Promise.all([fetchDepots(TOKEN), fetchVehicles(TOKEN)]);

    for (let depot of depots) {
      let r = await scheduleVehicles(depot, vehicles, TOKEN);

      process.stdout.write(`\n--- Depot ${r.depotID} ---\n`);
      process.stdout.write(`Budget: ${r.budget}h | Selected: ${r.selected.length} | Used: ${r.totalDur}h | Impact: ${r.totalImp}\n`);
      for (let v of r.selected) {
        process.stdout.write(`  ${v.TaskID} | ${v.Duration}h | impact ${v.Impact}\n`);
      }
    }

    await Log("backend", "info", "service", "done", TOKEN);
  } catch (err) {
    await Log("backend", "error", "service", `failed: ${err.message}`, TOKEN);
    process.exit(1);
  }
}

main();
