/**
 * PM2 process definition for the production game server.
 *
 * Run from the project root on the VPS:
 *   pm2 start ecosystem.config.cjs
 *
 * The Node server binds to loopback only; nginx terminates TLS and proxies
 * both HTTP and WebSocket (/ws) traffic to it.
 */
module.exports = {
  apps: [
    {
      name: 'loophunt',
      cwd: __dirname,
      script: 'npm',
      args: 'start',
      env: {
        NODE_ENV: 'production',
        PORT: '3001',
        HOST: '127.0.0.1',
      },
      autorestart: true,
      max_memory_restart: '600M',
      kill_timeout: 5000,
      time: true,
    },
  ],
};
