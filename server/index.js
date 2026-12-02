import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import { pool } from './db.js'
import { createSchema } from './create-schema.js'
import menusRouter from './routes/menus.js'
import ordersRouter from './routes/orders.js'

const app = express()
const port = Number(process.env.PORT) || 3001

app.use(cors({ origin: '*' }))
app.use(express.json())

app.get('/api/health', (req, res) => {
  res.json({ ok: true })
})

app.use('/api/menus', menusRouter)
app.use('/api/orders', ordersRouter)

app.use((req, res) => {
  res.status(404).json({ error: '요청한 API를 찾을 수 없습니다.' })
})

app.use((error, req, res, next) => {
  console.error(error)
  res.status(500).json({ error: '서버 오류가 발생했습니다.' })
})

createSchema()
  .then(() => {
    app.listen(port, '0.0.0.0', () => {
      console.log(`GOPASTA server listening on http://localhost:${port}`)
    })
  })
  .catch(async (error) => {
    console.error('데이터베이스 초기화 실패:', error)
    await pool.end()
    process.exit(1)
  })
