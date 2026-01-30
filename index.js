require("dotenv").config();
const cron = require("node-cron");
const processProdCalls = require("./processor");

console.log("🚀 Teams Notification Service Started");

// Runs every 5 seconds
cron.schedule("*/5 * * * * *", processProdCalls);
