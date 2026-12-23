module.exports = {
  apps: [
    {
      name: 'soulties-backend',
      script: 'src/index.js',        // your entry point
      watch: true,                     // acts like nodemon
      ignore_watch: [
        'node_modules',
        'logs',
        '*.log'
      ],
      env: {
        NODE_ENV: 'development',
        PORT: 4000
      },
      env_production: {
        NODE_ENV: 'production',
        PORT: 4000
      }
    }
  ]
};