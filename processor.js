const fs = require("fs");
const axios = require("axios");
const { sql, config } = require("./db");

const STATE_FILE = "./state.json";

/* -------------------- STATE HANDLING -------------------- */
function loadState() {
  if (!fs.existsSync(STATE_FILE)) {
    return { processed: {} };
  }

  const data = JSON.parse(fs.readFileSync(STATE_FILE, "utf8"));
  return { processed: data.processed || {} };
}

function saveState(state) {
  fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2));
}

/* -------------------- TEAMS SENDER -------------------- */
async function sendTeamsMessage(message) {
  await axios.post(process.env.TEAMS_WEBHOOK_URL, {
    title: "🚨 Production Call Alert",
    text: message
  });
}

/* -------------------- MAIN PROCESS -------------------- */
async function processProdCalls() {
  const state = loadState();

  try {
    await sql.connect(config);
    console.log("✅ DB Connected");

    const result = await sql.query`
      SELECT 
        pcl.*,
        cs.StationName
      FROM Prod_Call_Log pcl
      LEFT JOIN Config_Station cs
        ON pcl.StationID = cs.StationID
      WHERE pcl.Department IN (
        'Mold_Maintenance',
        'Machine_Maintenance',
        'Quality',
        'Material_RM',
        'Material_PKG'
      )
      ORDER BY pcl.UID ASC
    `;

    if (result.recordset.length === 0) {
      console.log("ℹ️ No production calls found");
      return;
    }

    for (const row of result.recordset) {

      const uid = Number(row.UID);
      const status = Number(row.CallStatus);
      const prevStatus = state.processed[uid];

      const department = row.Department.replace(/_/g, " ");
      const station = row.StationName || "Station";

      /* 🔔 CALL START */
      if (status === 1 && prevStatus !== 1) {

        const startMsg = `
🚨 **${department} Alert**
${department} service required on **${station}**.
Please attend and acknowledge.
`;

        await sendTeamsMessage(startMsg);
        console.log(`📣 OPEN ALERT SENT | UID:${uid} | ${department} | ${station}`);
      }

      /* ✅ CALL CLOSE */
      if (
        status === 0 &&
        prevStatus === 1 &&
        row.EndTime !== null
      ) {

        const closeMsg = `
Close
${department} service for ${station} has been attended and closed.
`;

        await sendTeamsMessage(closeMsg);
        console.log(`✅ CLOSE ALERT SENT | UID:${uid} | ${station}`);
      }

      // 🔒 Update state
      state.processed[uid] = status;
    }

    saveState(state);
    console.log("💾 State saved");

  } catch (err) {
    console.error("❌ ERROR:", err.message);
  }
}

module.exports = processProdCalls;
