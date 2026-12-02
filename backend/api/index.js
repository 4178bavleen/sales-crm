let app = null
let loadError = null

try {
  const appModule = require('../dist/app.js')
  app = appModule.default || appModule
} catch (err) {
  loadError = err
  console.error('Failed to initialize Express app on Vercel:', err)
}

module.exports = (req, res) => {
  if (loadError || !app) {
    const origin = req.headers?.origin
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin)
      res.setHeader('Access-Control-Allow-Credentials', 'true')
      res.setHeader('Vary', 'Origin')
    }
    res.statusCode = 500
    res.setHeader('Content-Type', 'application/json')
    res.end(
      JSON.stringify({
        success: false,
        error: {
          message:
            loadError instanceof Error
              ? loadError.message
              : 'Backend failed to initialize on server.',
        },
      }),
    )
    return
  }

  return app(req, res)
}
