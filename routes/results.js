const express = require('express')
const router  = express.Router()
const path    = require('path')
const fs      = require('fs')
const { fetchSchedule, fetchAllResults } = require('../utils/f1api')

router.get('/', async (req, res) => {
  try {
    const season = parseInt(req.query.season) || 2026
    const STATIC = path.join(__dirname, '..', 'data', `results-${season}.json`)
    if (fs.existsSync(STATIC)) {
      return res.json(JSON.parse(fs.readFileSync(STATIC, 'utf8')))
    }
    const schedule = await fetchSchedule(season)
    res.json(await fetchAllResults(schedule, season))
  } catch (e) {
    res.status(500).json({ error: e.message })
  }
})

module.exports = router
