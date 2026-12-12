const express = require('express')
const router  = express.Router()
const path    = require('path')
const fs      = require('fs')
const { apiFetch, fetchSchedule, normTeam, runBatched } = require('../utils/f1api')

router.get('/', async (req, res) => {
  try {
    const season = parseInt(req.query.season) || 2026
    const STATIC = path.join(__dirname, '..', 'data', `qualifying-${season}.json`)
    if (fs.existsSync(STATIC)) {
      return res.json(JSON.parse(fs.readFileSync(STATIC, 'utf8')))
    }

    const schedule = await fetchSchedule(season)
    const done = schedule.filter(r => r.status === 'done' || r.status === 'next')

    const sessions = await runBatched(done, async r => {
      let qualJson = null
      let sprintJson = null
      try {
        qualJson = await apiFetch(`/${season}/${r.round}/qualifying.json`)
        if (r.has_sprint) sprintJson = await apiFetch(`/${season}/${r.round}/sprint.json`)
      } catch { /* ignorar errores individuales */ }

      const qualRace = qualJson?.MRData?.RaceTable?.Races?.[0]
      if (!qualRace) {
        return r.status === 'next'
          ? { round: r.round, name: r.name, flag: r.flag, date_str: r.date_str, has_sprint: r.has_sprint, results: [], sprint_grid: null, pending: true }
          : null
      }

      const results = (qualRace.QualifyingResults || []).map(q => ({
        pos:         +q.position,
        driver_name: `${q.Driver.givenName} ${q.Driver.familyName}`,
        driver_code: q.Driver.code || q.Driver.familyName.slice(0,3).toUpperCase(),
        team:        normTeam(q.Constructor.name),
        q1: q.Q1 || '—', q2: q.Q2 || '—', q3: q.Q3 || '—',
      }))

      let sprint_grid = null
      if (r.has_sprint && sprintJson) {
        const sr = sprintJson?.MRData?.RaceTable?.Races?.[0]?.SprintResults || []
        if (sr.length) {
          sprint_grid = [...sr].sort((a, b) => +a.grid - +b.grid).map(s => ({
            sq_pos:      +s.grid,
            race_pos:    s.positionText === 'R' ? 'DNF' : +s.position,
            driver_name: `${s.Driver.givenName} ${s.Driver.familyName}`,
            driver_code: s.Driver.code || s.Driver.familyName.slice(0,3).toUpperCase(),
            team:        normTeam(s.Constructor.name),
            fastest_lap: s.FastestLap?.Time?.time || '—',
          }))
        }
      }

      return { round: r.round, name: r.name, flag: r.flag, date_str: r.date_str, has_sprint: r.has_sprint, results, sprint_grid }
    })

    res.json(sessions.filter(s => s && (s.results.length > 0 || s.pending)).sort((a, b) => a.round - b.round))
  } catch (e) {
    res.status(500).json({ error: e.message })
  }
})

module.exports = router
