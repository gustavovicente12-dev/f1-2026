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

async function jolpica(p, tries = 4) {
  for (let i = 0; i < tries; i++) {
    const ctrl  = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), 15000)
    try {
      const res = await fetch(BASE + p, { signal: ctrl.signal, headers: HEADERS })
      if (!res.ok) throw new Error('HTTP ' + res.status)
      return await res.json()
    } catch (e) {
      console.warn('  retry ' + i + '/' + tries + ' ' + p + ': ' + e.message)
      if (i < tries - 1) await new Promise(r => setTimeout(r, 1500 * (i + 1)))
    } finally {
      clearTimeout(timer)
    }
  }
  return null
}

const NAT_FLAGS = {
  'Italian':'it','British':'gb','Monégasque':'mc','Dutch':'nl','Australian':'au',
  'German':'de','Spanish':'es','French':'fr','Finnish':'fi','Mexican':'mx',
  'Canadian':'ca','Thai':'th','Argentine':'ar','Brazilian':'br','New Zealander':'nz',
  'Swedish':'se','American':'us','Japanese':'jp','Chinese':'cn','Russian':'ru',
  'Austrian':'at','Belgian':'be','Swiss':'ch','Danish':'dk','Polish':'pl',
  'South Korean':'kr','Bahraini':'bh','Monegasque':'mc',
}
const TEAM_COLORS = {
  'Mercedes':'#00D2BE','Ferrari':'#E8002D','McLaren':'#FF8000','Red Bull':'#3671C6',
  'Alpine':'#0093CC','Haas':'#B6BABD','Racing Bulls':'#6692FF','Williams':'#00A3E0',
  'Audi':'#BB86FC','Aston Martin':'#358C75','Cadillac':'#9E9E9E',
}
const RACE_KEY_MAP = {
  'Australia':'australia','China':'china','Japón':'japan','Miami':'miami',
  'Canadá':'canada','Mónaco':'monaco','España':'spain','Austria':'austria',
  'Gran Bretaña':'britain','Bélgica':'belgium','Hungría':'hungary',
  'Países Bajos':'netherlands','Italia':'italy','Madrid':'madrid',
  'Azerbaiyán':'azerbaijan','Malaysia':'malaysia','Singapur':'singapore',
  'EE.UU.':'usa','México':'mexico','Brasil':'brazil',
  'Las Vegas':'lasvegas','Qatar':'qatar','Abu Dhabi':'abudhabi',
}
const RACE_LABEL = {
  australia:'AUS',china:'CHN',japan:'JPN',miami:'MIA',canada:'CAN',
  monaco:'MON',spain:'ESP',austria:'AUT',britain:'GBR',belgium:'BEL',
  hungary:'HUN',netherlands:'NDL',italy:'ITA',madrid:'MAD',
  azerbaijan:'AZE',malaysia:'MAL',singapore:'SGP',usa:'USA',
  mexico:'MEX',brazil:'BRA',lasvegas:'LAS',qatar:'QAT',abudhabi:'ABU',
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
function calcAge(dob) {
  if (!dob) return null
  const t = new Date(), b = new Date(dob)
  let a = t.getFullYear() - b.getFullYear()
  const m = t.getMonth() - b.getMonth()
  if (m < 0 || (m === 0 && t.getDate() < b.getDate())) a--
  return a
}
function fmtDob(dob) {
  if (!dob) return ''
  const [y, m, d] = dob.split('-')
  return `${d}-${m}-${y}`
}

;(async () => {
  console.log('Fetching driver standings...')
  const drvJson = await jolpica('/2026/driverStandings.json')
  console.log('Fetching constructor standings...')
  const ctrJson = await jolpica('/2026/constructorStandings.json')

  if (!drvJson || !ctrJson) {
    console.error('Failed to fetch standings from Jolpica')
    process.exit(1)
  }

  const drvList = drvJson.MRData.StandingsTable.StandingsLists[0]?.DriverStandings || []
  const drivers = drvList.map(e => ({
    pos:    +e.position,
    flag:   NAT_FLAGS[e.Driver.nationality] || '',
    name:   `${e.Driver.givenName} ${e.Driver.familyName}`,
    short:  e.Driver.code || e.Driver.familyName.slice(0, 3).toUpperCase(),
    team:   normTeam(e.Constructors[0]?.name || ''),
    number: +e.Driver.permanentNumber || 0,
    pts:    +e.points,
    wins:   +e.wins,
    nat:    e.Driver.nationality,
    age:    calcAge(e.Driver.dateOfBirth),
    born:   fmtDob(e.Driver.dateOfBirth),
    emoji:  '🏎️',
  }))

  const ctrList = ctrJson.MRData.StandingsTable.StandingsLists[0]?.ConstructorStandings || []
  const constructors = ctrList.map(e => {
    const team    = normTeam(e.Constructor.name)
    const teamDrv = drivers.filter(d => d.team === team)
    return {
      pos:       +e.position,
      name:      team,
      engine:    team,
      pts:       +e.points,
      wins:      +e.wins,
      color_hex: TEAM_COLORS[team] || '#666',
      driver1:   teamDrv[0]?.short || '',
      driver2:   teamDrv[1]?.short || '',
    }
  })

  const calendar   = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'calendar-2026.json'), 'utf8'))
  const allResults = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'results-2026.json'), 'utf8'))

  const doneRaces = calendar.filter(r => r.status === 'done')
  const raceOrder = doneRaces.map(r => {
    const k = RACE_KEY_MAP[r.name] || r.name.toLowerCase().replace(/[^a-z]/g, '')
    return { key: k, label: RACE_LABEL[k] || r.name.slice(0, 3).toUpperCase(), name: r.name, flag: r.flag || '', has_sprint: r.has_sprint || false }
  })

  const pointsMap = {}
  allResults.forEach(r => {
    const k = RACE_KEY_MAP[r.race_name] || r.race_name.toLowerCase().replace(/[^a-z]/g, '')
    if (!pointsMap[r.driver_name]) pointsMap[r.driver_name] = { driver_name: r.driver_name }
    pointsMap[r.driver_name][k] = (pointsMap[r.driver_name][k] || 0) + r.pts
    if (r.race_type === 'race')   pointsMap[r.driver_name][k + '_r'] = (pointsMap[r.driver_name][k + '_r'] || 0) + r.pts
    else if (r.race_type === 'sprint') pointsMap[r.driver_name][k + '_s'] = (pointsMap[r.driver_name][k + '_s'] || 0) + r.pts
  })

  const lastRaceBase    = [...calendar].reverse().find(r => r.status === 'done')
  const lastRaceResults = allResults
    .filter(r => r.race_name === lastRaceBase.name && r.race_type === 'race')
    .sort((a, b) => a.pos - b.pos)
  const podium = lastRaceResults.slice(0, 3).map(r => ({ pos: r.pos, name: r.driver_name, team: r.team }))

  const stats = {
    leader:         drivers[0] || null,
    topTeam:        constructors[0] || null,
    nextRace:       null,
    lastRace:       { ...lastRaceBase, podium },
    top5Drivers:    drivers.slice(0, 5),
    racePoints:     Object.values(pointsMap),
    completedRaces: raceOrder,
  }

  fs.writeFileSync(path.join(DATA_DIR, 'stats-2026.json'), JSON.stringify(stats, null, 2), 'utf8')
  console.log('Leader:', stats.leader?.name, stats.leader?.pts, 'pts')
  console.log('Top team:', stats.topTeam?.name, stats.topTeam?.pts, 'pts')
  console.log('Last race:', stats.lastRace?.name, '- podium:', podium.map(p => p.name).join(', '))
  console.log('Drivers:', drivers.length, '| Constructors:', constructors.length)
  console.log('Done -> data/stats-2026.json')
})()
