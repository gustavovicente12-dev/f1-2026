/**
 * Fetches the 6 missing qualifying sessions and merges them into qualifying-2026.json
 */
const fs   = require('fs')
const path = require('path')

const BASE    = 'https://api.jolpi.ca/ergast/f1'
const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  'Accept': 'application/json, text/plain, */*',
  'Accept-Language': 'es-ES,es;q=0.9,en;q=0.8',
  'Referer': 'https://jolpi.ca/',
  'Origin': 'https://jolpi.ca',
}
const DATA_DIR = path.join(__dirname, '..', 'data')

function sleep(ms) { return new Promise(r => setTimeout(r, ms)) }

async function jolpica(p, tries = 5) {
  for (let i = 0; i < tries; i++) {
    const ctrl  = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), 20000)
    try {
      const res = await fetch(BASE + p, { signal: ctrl.signal, headers: HEADERS })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      return await res.json()
    } catch (e) {
      console.warn(`  retry ${i+1}/${tries}: ${e.message}`)
      if (i < tries - 1) await sleep(2000 * (i + 1))
    } finally {
      clearTimeout(timer)
    }
  }
  return null
}

function normTeam(n) {
  const M = {
    'Red Bull Racing':'Red Bull','RB F1 Team':'Racing Bulls',
    'Visa Cash App RB':'Racing Bulls','VCARB':'Racing Bulls',
    'Haas F1 Team':'Haas','Alpine F1 Team':'Alpine',
    'Aston Martin':'Aston Martin','Cadillac F1 Team':'Cadillac',
  }
  return M[n] || n
}

;(async () => {
  const calendar = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'calendar-2026.json'), 'utf8'))
  const existing = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'qualifying-2026.json'), 'utf8'))

  const existingRounds = new Set(existing.map(r => r.round))
  const missing = calendar.filter(r => r.status === 'done' && !existingRounds.has(r.round))

  console.log(`Fetching ${missing.length} missing qualifying sessions: ${missing.map(r => `R${r.round} ${r.name}`).join(', ')}`)

  const newSessions = []

  for (const race of missing) {
    process.stdout.write(`  R${race.round} ${race.name}... `)
    await sleep(1500)

    const qualJson = await jolpica(`/2026/${race.round}/qualifying.json`)
    let sprintJson = null
    if (race.has_sprint) {
      await sleep(1000)
      sprintJson = await jolpica(`/2026/${race.round}/sprint.json`)
    }

    const qualRace = qualJson?.MRData?.RaceTable?.Races?.[0]
    if (!qualRace) {
      console.log('no qual data')
      continue
    }

    const results = (qualRace.QualifyingResults || []).map(q => ({
      pos:         +q.position,
      driver_name: `${q.Driver.givenName} ${q.Driver.familyName}`,
      driver_code: q.Driver.code || q.Driver.familyName.slice(0, 3).toUpperCase(),
      team:        normTeam(q.Constructor.name),
      q1: q.Q1 || '—', q2: q.Q2 || '—', q3: q.Q3 || '—',
    }))

    let sprint_grid = null
    if (race.has_sprint && sprintJson) {
      const sr = sprintJson?.MRData?.RaceTable?.Races?.[0]?.SprintResults || []
      if (sr.length) {
        sprint_grid = [...sr].sort((a, b) => +a.grid - +b.grid).map(s => ({
          sq_pos:      +s.grid,
          race_pos:    s.positionText === 'R' ? 'DNF' : +s.position,
          driver_name: `${s.Driver.givenName} ${s.Driver.familyName}`,
          driver_code: s.Driver.code || s.Driver.familyName.slice(0, 3).toUpperCase(),
          team:        normTeam(s.Constructor.name),
          fastest_lap: s.FastestLap?.Time?.time || '—',
        }))
      }
    }

    newSessions.push({
      round:       race.round,
      name:        race.name,
      flag:        race.flag,
      date_str:    race.date_str,
      has_sprint:  race.has_sprint,
      results,
      sprint_grid,
    })

    console.log(`${results.length} drivers`)
    await sleep(1000)
  }

  if (newSessions.length === 0) {
    console.log('No new sessions fetched — Jolpica may still be rate-limiting')
    process.exit(0)
  }

  const merged = [...existing, ...newSessions].sort((a, b) => a.round - b.round)
  fs.writeFileSync(path.join(DATA_DIR, 'qualifying-2026.json'), JSON.stringify(merged, null, 2), 'utf8')
  console.log(`\nSaved ${merged.length} total sessions to qualifying-2026.json`)
})()
