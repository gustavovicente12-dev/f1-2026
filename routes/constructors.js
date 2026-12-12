const express = require('express')
const router  = express.Router()
const { fetchDriverStandings, fetchConstructorStandings } = require('../utils/f1api')

router.get('/', async (req, res) => {
  try {
    const season = parseInt(req.query.season) || 2026
    const drivers = await fetchDriverStandings(season)
    res.json(await fetchConstructorStandings(drivers, season))
  } catch (e) {
    res.status(500).json({ error: e.message })
  }
})

module.exports = router
