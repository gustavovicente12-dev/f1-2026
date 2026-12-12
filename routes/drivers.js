const express = require('express')
const router  = express.Router()
const { fetchDriverStandings } = require('../utils/f1api')

router.get('/', async (req, res) => {
  try {
    const season = parseInt(req.query.season) || 2026
    res.json(await fetchDriverStandings(season))
  } catch (e) {
    res.status(500).json({ error: e.message })
  }
})

module.exports = router
