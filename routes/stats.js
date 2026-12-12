const express = require('express')
const router  = express.Router()
const path    = require('path')
const fs      = require('fs')
const {
  fetchDriverStandings,
  fetchConstructorStandings,
  fetchSchedule,
  fetchAllResults,
  fetchRaceResults,
  buildRacePoints,
} = require('../utils/f1api')

router.get('/', async (req, res) => {
  try {
    const season = parseInt(req.query.season) || 2026
    const STATIC = path.join(__dirname, '..', 'data', `stats-${season}.json`)
    if (fs.existsSync(STATIC)) {
      return res.json(JSON.parse(fs.readFileSync(STATIC, 'utf8')))
    }

    const [drivers, schedule] = await Promise.all([
      fetchDriverStandings(season),
      fetchSchedule(season),
    ])
    const [constructors, allResults] = await Promise.all([
      fetchConstructorStandings(drivers, season),
      fetchAllResults(schedule, season),
    ])

    const { racePoints, completedRaces } = buildRacePoints(allResults, schedule)

    const leader       = drivers[0] || null
    const topTeam      = constructors[0] || null
    const nextRace     = schedule.find(r => r.status === 'next') || null
    const lastRaceBase = [...schedule].reverse().find(r => r.status === 'done') || null

    let lastRace = lastRaceBase
    if (lastRaceBase) {
      const results = await fetchRaceResults(lastRaceBase.round, lastRaceBase.name, season)
      const podium  = results.slice(0, 3).map(r => ({
        pos:  r.pos,
        name: r.driver_name,
        team: r.team,
      }))
      lastRace = { ...lastRaceBase, podium }
    }

    res.json({
      leader,
      topTeam,
      nextRace,
      lastRace,
      top5Drivers: drivers.slice(0, 5),
      racePoints,
      completedRaces,
    })
  } catch (e) {
    res.status(500).json({ error: e.message })
  }
})

module.exports = router
