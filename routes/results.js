const express = require('express')
const router  = express.Router()
const path    = require('path')
const fs      = require('fs')
const { fetchSchedule, fetchAllResults } = require('../utils/f1api')

const STATIC = path.join(__dirname, '..', 'data', 'results-2026.json')

router.get('/', async (req, res) => {
  try {
    // Servir desde JSON estático si existe (temporada completada)
    if (fs.existsSync(STATIC)) {
      return res.json(JSON.parse(fs.readFileSync(STATIC, 'utf8')))
    }
    const schedule = await fetchSchedule()
    res.json(await fetchAllResults(schedule))
  } catch (e) {
    res.status(500).json({ error: e.message })
  }
})

module.exports = router
