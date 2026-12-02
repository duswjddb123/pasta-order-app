import { Router } from 'express'
import { pool } from '../db.js'

const router = Router()

router.get('/', async (req, res, next) => {
  try {
    const menusResult = await pool.query(
      `SELECT id, name, description, price, image_url, stock_quantity, created_at, updated_at
       FROM menus
       ORDER BY id ASC`
    )
    const optionsResult = await pool.query(
      `SELECT id, menu_id, name, price
       FROM options
       ORDER BY id ASC`
    )

    const menus = menusResult.rows.map((menu) => ({
      ...menu,
      price: Number(menu.price),
      stock_quantity: Number(menu.stock_quantity),
      options: optionsResult.rows
        .filter((option) => option.menu_id === menu.id)
        .map((option) => ({
          id: option.id,
          name: option.name,
          price: Number(option.price),
        })),
    }))

    res.json(menus)
  } catch (error) {
    next(error)
  }
})

router.patch('/:id/stock', async (req, res, next) => {
  const menuId = Number(req.params.id)
  const delta = Number(req.body?.delta)

  if (!Number.isInteger(menuId) || menuId <= 0) {
    return res.status(400).json({ error: '메뉴 id가 올바르지 않습니다.' })
  }
  if (!Number.isInteger(delta) || delta === 0) {
    return res.status(400).json({ error: '재고 변경 값(delta)은 0이 아닌 정수여야 합니다.' })
  }

  try {
    const updated = await pool.query(
      `UPDATE menus
       SET stock_quantity = stock_quantity + $1,
           updated_at = NOW()
       WHERE id = $2
         AND stock_quantity + $1 >= 0
       RETURNING id, name, stock_quantity`,
      [delta, menuId]
    )

    if (updated.rowCount > 0) {
      return res.json({
        ...updated.rows[0],
        stock_quantity: Number(updated.rows[0].stock_quantity),
      })
    }

    const existing = await pool.query('SELECT id, stock_quantity FROM menus WHERE id = $1', [menuId])
    if (existing.rowCount === 0) {
      return res.status(404).json({ error: '메뉴를 찾을 수 없습니다.' })
    }
    return res.status(400).json({ error: '재고는 0개 미만이 될 수 없습니다.' })
  } catch (error) {
    next(error)
  }
})

export default router
