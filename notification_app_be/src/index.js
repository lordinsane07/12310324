const { getTopN } = require("./notifications");
const { Log } = require("../../logging_middleware/src");
const fs = require("fs");

try {
  let raw = fs.readFileSync(__dirname + "/../../.env", "utf8");
  raw.split("\n").forEach(l => {
    let [k, ...v] = l.split("=");
    if (k) process.env[k.trim()] = v.join("=").trim();
  });
} catch(e) {}

const TOKEN = process.env.AUTH_TOKEN;

async function main() {
  try {
    let results = await getTopN(TOKEN, 10);

    process.stdout.write(`\nTop 10 Priority Notifications:\n\n`);
    results.forEach((n, i) => {
      process.stdout.write(`${i + 1}. [${n.Type}] ${n.Message} (score: ${n.score.toFixed(1)})\n`);
      process.stdout.write(`   ${n.Timestamp} | ${n.ID}\n\n`);
    });

    await Log("backend", "info", "service", "done", TOKEN);
  } catch (err) {
    await Log("backend", "error", "service", `error: ${err.message}`, TOKEN);
    process.exit(1);
  }
}

main();
