const fs = require("fs");
const axios = require("axios");
const { sql, config } = require("./db");

const STATE_FILE = "./state.json";

function getLastUID() {
  return JSON.parse(fs.readFileSync(STATE_FILE)).lastUID;
}

function saveLastUID(uid) {
  fs.writeFileSync(STATE_FILE, JSON.stringify({ lastUID: uid }));
}

async function processProdCalls() {
  let lastUID = getLastUID();

  try {
    await sql.connect(config);

    const result = await sql.query`
      SELECT *
      FROM Prod_Call_Log
      WHERE UID > ${lastUID}
        AND Department IN ('Maintenance', 'Quality')
      ORDER BY UID ASC
    `;

    for (const row of result.recordset) {
      await axios.post(process.env.TEAMS_WEBHOOK_URL, {
        title: "🚨 Production Call Alert",
        text: `
**Department:** ${row.Department}  
**Line ID:** ${row.LineID}  
**Station:** ${row.StationID}  
**Shift:** ${row.ProdShift}  
**Status:** ${row.CallStatus}  
**Duration:** ${row.CallDuration} mins  
**Start Time:** ${row.StartTime}
`
      });

      saveLastUID(row.UID);
      lastUID = row.UID;
    }
  } catch (err) {
    console.error("Error:", err.message);
  }
}

module.exports = processProdCalls;
