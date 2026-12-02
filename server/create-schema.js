import 'dotenv/config'
import path from 'path'
import pg from 'pg'
import { fileURLToPath } from 'url'
import { pool } from './db.js'

const { Pool } = pg

const SAMPLE_MENUS = [
  {
    name: '봉골레 파스타',
    description: '조개와 마늘, 올리브유의 봉골레',
    price: 15000,
    image_url: '/vongole.jpg',
    stock_quantity: 10,
  },
  {
    name: '로제 파스타',
    description: '새우가 올라간 부드러운 로제 파스타',
    price: 14000,
    image_url: '/rose.png',
    stock_quantity: 10,
  },
  {
    name: '까르보나라 파스타',
    description: '베이컨과 치즈의 까르보나라',
    price: 13000,
    image_url: '/carbonara.png',
    stock_quantity: 10,
  },
]

const SAMPLE_OPTIONS = [
  { name: '치즈 추가', price: 1000 },
  { name: '페퍼론치노 추가', price: 0 },
]

function assertDbName(name) {
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) {
    throw new Error('DB_NAME 형식이 올바르지 않습니다.')
  }
  return name
}

async function ensureDatabase() {
  if (process.env.DATABASE_URL) return

  const database = assertDbName(process.env.DB_NAME || 'pasta_order_db')
  const useSsl = process.env.NODE_ENV === 'production'
  const admin = new Pool({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 5432,
    database: 'postgres',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || 'postgres',
    ssl: useSsl ? { rejectUnauthorized: false } : false,
  })

  try {
    const exists = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [database])
    if (exists.rowCount === 0) {
      await admin.query(`CREATE DATABASE ${database}`)
    }
  } finally {
    await admin.end()
  }
}

export async function createSchema() {
  await ensureDatabase()
  const client = await pool.connect()

  try {
    await client.query('BEGIN')
    await client.query(`
      CREATE TABLE IF NOT EXISTS menus (
        id SERIAL PRIMARY KEY,
        name VARCHAR(100) NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        price INTEGER NOT NULL CHECK (price >= 0),
        image_url TEXT,
        stock_quantity INTEGER NOT NULL DEFAULT 0 CHECK (stock_quantity >= 0),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS options (
        id SERIAL PRIMARY KEY,
        menu_id INTEGER NOT NULL REFERENCES menus(id) ON DELETE CASCADE,
        name VARCHAR(100) NOT NULL,
        price INTEGER NOT NULL DEFAULT 0 CHECK (price >= 0)
      );

      CREATE TABLE IF NOT EXISTS orders (
        id SERIAL PRIMARY KEY,
        total_price INTEGER NOT NULL CHECK (total_price >= 0),
        status VARCHAR(20) NOT NULL DEFAULT '주문 접수'
          CHECK (status IN ('주문 접수', '제조 중', '제조 완료')),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS order_items (
        id SERIAL PRIMARY KEY,
        order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
        menu_id INTEGER NOT NULL REFERENCES menus(id),
        menu_name VARCHAR(100) NOT NULL,
        options JSONB NOT NULL DEFAULT '[]'::jsonb,
        quantity INTEGER NOT NULL CHECK (quantity > 0),
        item_price INTEGER NOT NULL CHECK (item_price >= 0)
      );

      CREATE INDEX IF NOT EXISTS idx_options_menu_id ON options(menu_id);
      CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON order_items(order_id);
      CREATE INDEX IF NOT EXISTS idx_orders_created_at ON orders(created_at DESC);
    `)

    const existing = await client.query('SELECT id FROM menus LIMIT 1')
    if (existing.rowCount === 0) {
      for (const menu of SAMPLE_MENUS) {
        const inserted = await client.query(
          `INSERT INTO menus (name, description, price, image_url, stock_quantity)
           VALUES ($1, $2, $3, $4, $5)
           RETURNING id`,
          [menu.name, menu.description, menu.price, menu.image_url, menu.stock_quantity]
        )
        const menuId = inserted.rows[0].id
        for (const option of SAMPLE_OPTIONS) {
          await client.query(
            'INSERT INTO options (menu_id, name, price) VALUES ($1, $2, $3)',
            [menuId, option.name, option.price]
          )
        }
      }
    }

    await client.query('COMMIT')
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
  }
}

const thisFile = fileURLToPath(import.meta.url)
const entryFile = process.argv[1] ? path.resolve(process.argv[1]) : ''

if (thisFile === entryFile) {
  createSchema()
    .then(async () => {
      console.log('스키마 생성 및 샘플 데이터 준비 완료')
      await pool.end()
    })
    .catch(async (error) => {
      console.error(error)
      await pool.end()
      process.exit(1)
    })
}
