const express = require('express')
const router  = express.Router()
const path    = require('path')
const fs      = require('fs')
const { fetchSchedule } = require('../utils/f1api')

const STATIC = path.join(__dirname, '..', 'data', 'calendar-2026.json')

router.get('/', async (req, res) => {
  try {
    if (fs.existsSync(STATIC)) {
      return res.json(JSON.parse(fs.readFileSync(STATIC, 'utf8')))
    }
    res.json(await fetchSchedule())
  } catch (e) {
    res.status(500).json({ error: e.message })
  }
})

module.exports = router
