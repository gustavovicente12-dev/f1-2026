/**
 * Genera los archivos JSON estáticos de la temporada 2026 completa.
 * Correr una sola vez: node scripts/seed-static.js
 * Los archivos quedan en data/ y el servidor los sirve sin llamar a Jolpica.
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
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true })

async function jolpica(path, timeout = 15000) {
  const ctrl  = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), timeout)
  try {
    const res = await fetch(`${BASE}${path}`, { signal: ctrl.signal, headers: HEADERS })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return await res.json()
  } finally {
    clearTimeout(timer)
  }
}

function sleep(ms) { return new Promise(r => setTimeout(r, ms)) }

async function fetchWithRetry(path, tries = 3, delay = 1000) {
  for (let i = 0; i < tries; i++) {
    try {
      return await jolpica(path)
    } catch (e) {
      console.warn(`  retry ${i+1}/${tries} for ${path}: ${e.message}`)
      if (i < tries - 1) await sleep(delay * (i + 1))
    }
  }
  return null
}

const RACE_SHORT = {
  'Australian Grand Prix':    'Australia',
  'Chinese Grand Prix':       'China',
  'Japanese Grand Prix':      'Japón',
  'Miami Grand Prix':         'Miami',
  'Canadian Grand Prix':      'Canadá',
  'Monaco Grand Prix':        'Mónaco',
  'Spanish Grand Prix':       'España',
  'Barcelona Grand Prix':     'España',
  'Austrian Grand Prix':      'Austria',
  'British Grand Prix':       'Gran Bretaña',
  'Belgian Grand Prix':       'Bélgica',
  'Hungarian Grand Prix':     'Hungría',
  'Dutch Grand Prix':         'Países Bajos',
  'Italian Grand Prix':       'Italia',
  'Madrid Grand Prix':        'Madrid',
  'Azerbaijan Grand Prix':    'Azerbaiyán',
  'Singapore Grand Prix':     'Singapur',
  'United States Grand Prix': 'EE.UU.',
  'Mexico City Grand Prix':   'México',
  'São Paulo Grand Prix':     'Brasil',
  'Brazilian Grand Prix':     'Brasil',
  'Malaysian Grand Prix':     'Malaysia',
  'Bahrain Grand Prix in Malaysia': 'Malaysia',
  'Las Vegas Grand Prix':     'Las Vegas',
  'Qatar Grand Prix':         'Qatar',
  'Abu Dhabi Grand Prix':     'Abu Dhabi',
  'Saudi Arabian Grand Prix': 'Arabia Saudita',
  'Bahrain Grand Prix':       'Bahrain',
}

const TEAM_MAP = {
  'Red Bull Racing': 'Red Bull', 'RB F1 Team': 'Racing Bulls',
  'Visa Cash App RB': 'Racing Bulls', 'VCARB': 'Racing Bulls',
  'Haas F1 Team': 'Haas', 'Alpine F1 Team': 'Alpine',
  'Aston Martin': 'Aston Martin', 'Cadillac F1 Team': 'Cadillac',
}
function normTeam(n) { return TEAM_MAP[n] || n }
function raceShort(n) { return RACE_SHORT[n] || n.replace(' Grand Prix', '') }

;(async () => {
  // 1. Schedule
  console.log('Fetching schedule...')
  const schedJson = await fetchWithRetry('/2026.json')
  const resultsJson = await fetchWithRetry('/2026/results.json?limit=500')
  await sleep(400)

  if (!schedJson) { console.error('Failed to fetch schedule'); process.exit(1) }

  const winnerByRound = {}
  for (const r of (resultsJson?.MRData?.RaceTable?.Races || [])) {
    winnerByRound[r.round] = r.Results?.[0]?.Driver?.familyName || null
  }

  const NAT_FLAGS = {
    'Italian':'it','British':'gb','Monégasque':'mc','Dutch':'nl',
    'Australian':'au','German':'de','Spanish':'es','French':'fr',
    'Finnish':'fi','Mexican':'mx','Canadian':'ca','Thai':'th',
    'Argentine':'ar','Brazilian':'br','New Zealander':'nz','Swedish':'se',
    'American':'us','Japanese':'jp','Chinese':'cn','Russian':'ru',
    'Austrian':'at','Belgian':'be','Swiss':'ch','Danish':'dk',
    'Polish':'pl','South Korean':'kr','Bahraini':'bh','Monegasque':'mc',
  }
  const COUNTRY_FLAGS = {
    'Australia':'au','China':'cn','Japan':'jp','USA':'us','Canada':'ca',
    'Monaco':'mc','Spain':'es','Austria':'at','UK':'gb','Belgium':'be',
    'Hungary':'hu','Netherlands':'nl','Italy':'it','Azerbaijan':'az',
    'Singapore':'sg','Mexico':'mx','Brazil':'br','Qatar':'qa',
    'UAE':'ae','Saudi Arabia':'sa','Bahrain':'bh',
  }

  const today = new Date().toISOString().slice(0, 10)
  let foundNext = false
  const races = schedJson.MRData.RaceTable.Races || []

  const calendar = races.map(r => {
    const isPast = r.date < today || !!winnerByRound[r.round]
    const isNext = !isPast && !foundNext
    if (isNext) foundNext = true
    const status = isPast ? 'done' : isNext ? 'next' : 'upcoming'
    const isMadrid = r.Circuit.circuitName === 'Madring'
    const utcToART = (d, t) => {
      if (!d || !t) return null
      const dt = new Date(`${d}T${t}`)
      if (isNaN(dt)) return null
      const art = new Date(dt.getTime() - 3 * 3600e3)
      const hh = String(art.getUTCHours()).padStart(2,'0')
      const mm = String(art.getUTCMinutes()).padStart(2,'0')
      const DAYS = ['Dom','Lun','Mar','Mié','Jue','Vie','Sáb']
      return { time: `${hh}:${mm}`, day: DAYS[art.getUTCDay()], utc: dt.getTime() }
    }
    return {
      round: +r.round, flag: COUNTRY_FLAGS[r.Circuit.Location.country] || '',
      name: isMadrid ? 'Madrid' : raceShort(r.raceName),
      circuit: isMadrid ? 'Circuito de Madrid' : r.Circuit.circuitName,
      date_str: r.date, status, winner: winnerByRound[r.round] || null,
      has_sprint: !!r.Sprint,
      sessions: {
        fp1: utcToART(r.FirstPractice?.date, r.FirstPractice?.time),
        fp2: utcToART(r.SecondPractice?.date, r.SecondPractice?.time),
        fp3: utcToART(r.ThirdPractice?.date, r.ThirdPractice?.time),
        sq: utcToART(r.SprintQualifying?.date, r.SprintQualifying?.time),
        sprint: utcToART(r.Sprint?.date, r.Sprint?.time),
        qualifying: utcToART(r.Qualifying?.date, r.Qualifying?.time),
        race: utcToART(r.date, r.time),
      },
    }
  })

  fs.writeFileSync(path.join(DATA_DIR, 'calendar-2026.json'), JSON.stringify(calendar, null, 2))
  console.log(`  calendar: ${calendar.length} races`)

  // 2. Race results per round (sequential, 350ms between requests)
  console.log('Fetching race results per round...')
  const allResults = []
  const done = calendar.filter(r => r.status === 'done')

  for (const race of done) {
    process.stdout.write(`  R${race.round} ${race.name}...`)
    const json = await fetchWithRetry(`/2026/${race.round}/results.json`)
    if (json?.MRData?.RaceTable?.Races?.[0]) {
      const r = json.MRData.RaceTable.Races[0]
      for (const e of (r.Results || [])) {
        allResults.push({
          race_name: race.name, race_type: 'race',
          pos: +e.position, driver_name: `${e.Driver.givenName} ${e.Driver.familyName}`,
          driver_code: e.Driver.code || e.Driver.familyName.slice(0,3).toUpperCase(),
          team: normTeam(e.Constructor.name), pts: +e.points,
          fastest_lap: e.FastestLap?.rank === '1',
          dnf: e.status !== 'Finished' && e.status !== 'Lapped' && !e.status.startsWith('+'),
        })
      }
      console.log(` ${r.Results?.length || 0} drivers`)
    } else {
      console.log(' no data')
    }
    await sleep(350)
  }

  // Sprint results
  const sprints = done.filter(r => r.has_sprint)
  for (const race of sprints) {
    process.stdout.write(`  R${race.round} ${race.name} [sprint]...`)
    const json = await fetchWithRetry(`/2026/${race.round}/sprint.json`)
    if (json?.MRData?.RaceTable?.Races?.[0]) {
      const r = json.MRData.RaceTable.Races[0]
      for (const e of (r.SprintResults || [])) {
        allResults.push({
          race_name: race.name, race_type: 'sprint',
          pos: +e.position, driver_name: `${e.Driver.givenName} ${e.Driver.familyName}`,
          driver_code: e.Driver.code || e.Driver.familyName.slice(0,3).toUpperCase(),
          team: normTeam(e.Constructor.name), pts: +e.points,
          fastest_lap: false,
          dnf: e.status !== 'Finished' && !e.status.startsWith('+'),
        })
      }
      console.log(` ${r.SprintResults?.length || 0} drivers`)
    } else {
      console.log(' no data')
    }
    await sleep(350)
  }

  fs.writeFileSync(path.join(DATA_DIR, 'results-2026.json'), JSON.stringify(allResults, null, 2))
  console.log(`  results total: ${allResults.length}`)

  // 3. Qualifying per round
  console.log('Fetching qualifying...')
  const qualSessions = []
  for (const race of done) {
    process.stdout.write(`  R${race.round} ${race.name}...`)
    const qualJson = await fetchWithRetry(`/2026/${race.round}/qualifying.json`)
    let sprintJson = null
    if (race.has_sprint) {
      await sleep(200)
      sprintJson = await fetchWithRetry(`/2026/${race.round}/sprint.json`)
    }

    const qualRace = qualJson?.MRData?.RaceTable?.Races?.[0]
    if (!qualRace) { console.log(' no qual data'); await sleep(350); continue }

    const results = (qualRace.QualifyingResults || []).map(q => ({
      pos: +q.position,
      driver_name: `${q.Driver.givenName} ${q.Driver.familyName}`,
      driver_code: q.Driver.code || q.Driver.familyName.slice(0,3).toUpperCase(),
      team: normTeam(q.Constructor.name),
      q1: q.Q1 || '—', q2: q.Q2 || '—', q3: q.Q3 || '—',
    }))

    let sprint_grid = null
    if (race.has_sprint && sprintJson) {
      const sr = sprintJson?.MRData?.RaceTable?.Races?.[0]?.SprintResults || []
      if (sr.length) {
        sprint_grid = [...sr].sort((a, b) => +a.grid - +b.grid).map(s => ({
          sq_pos: +s.grid, race_pos: s.positionText === 'R' ? 'DNF' : +s.position,
          driver_name: `${s.Driver.givenName} ${s.Driver.familyName}`,
          driver_code: s.Driver.code || s.Driver.familyName.slice(0,3).toUpperCase(),
          team: normTeam(s.Constructor.name),
          fastest_lap: s.FastestLap?.Time?.time || '—',
        }))
      }
    }

    qualSessions.push({ round: race.round, name: race.name, flag: race.flag, date_str: race.date_str, has_sprint: race.has_sprint, results, sprint_grid })
    console.log(` ${results.length} drivers`)
    await sleep(350)
  }

  fs.writeFileSync(path.join(DATA_DIR, 'qualifying-2026.json'), JSON.stringify(qualSessions, null, 2))
  console.log(`  qualifying: ${qualSessions.length} sessions`)

  console.log('\nDone! Files saved to data/')
})()
