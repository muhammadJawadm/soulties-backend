// PM2 process file. Run with: npm run pm2:start:prod
module.exports = {
  apps: [
    {
      name: "soulties-backend",
      script: "src/index.js",
      // One instance only: scheduled jobs (horoscopes, daily pulls) run inside the API process.
      instances: 1,
      exec_mode: "fork",
      watch: false, // never restart production because a file changed
      max_memory_restart: "450M", // sized for a 1 GB machine (add swap, see docs/DEPLOY-EC2.md),
      kill_timeout: 10000, // let in-flight requests finish (matches the graceful shutdown)
      env: { NODE_ENV: "development" },
      env_production: { NODE_ENV: "production" },
    },
  ],
};
