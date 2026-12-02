import { Router } from 'express'
import { pool } from '../db.js'

const router = Router()

const NEXT_STATUS = {
  '주문 접수': '제조 중',
  '제조 중': '제조 완료',
}

function httpError(status, message) {
  const error = new Error(message)
  error.status = status
  return error
}

function mapOrderItem(item) {
  const options = Array.isArray(item.options)
    ? item.options
    : JSON.parse(item.options || '[]')

  return {
    id: item.id,
    order_id: item.order_id,
    menu_id: item.menu_id,
    menu_name: item.menu_name,
    options,
    quantity: Number(item.quantity),
    item_price: Number(item.item_price),
  }
}

router.get('/', async (req, res, next) => {
  try {
    const ordersResult = await pool.query(
      `SELECT id, total_price, status, created_at
       FROM orders
       ORDER BY created_at DESC, id DESC`
    )
    const itemsResult = await pool.query(
      `SELECT id, order_id, menu_id, menu_name, options, quantity, item_price
       FROM order_items
       ORDER BY id ASC`
    )

    const itemsByOrder = new Map()
    for (const item of itemsResult.rows) {
      const list = itemsByOrder.get(item.order_id) || []
      list.push(mapOrderItem(item))
      itemsByOrder.set(item.order_id, list)
    }

    res.json(
      ordersResult.rows.map((order) => ({
        id: order.id,
        total_price: Number(order.total_price),
        status: order.status,
        created_at: order.created_at,
        items: itemsByOrder.get(order.id) || [],
      }))
    )
  } catch (error) {
    next(error)
  }
})

router.post('/', async (req, res, next) => {
  const items = req.body?.items
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: '주문 항목이 없습니다.' })
  }

  const client = await pool.connect()
  try {
    await client.query('BEGIN')

    const prepared = []
    let totalPrice = 0

    for (const item of items) {
      const menuId = Number(item.menu_id)
      const quantity = Number(item.quantity)
      const optionIds = [...new Set((item.option_ids || []).map(Number))]

      if (!Number.isInteger(menuId) || menuId <= 0 || !Number.isInteger(quantity) || quantity <= 0) {
        throw httpError(400, '주문 항목이 올바르지 않습니다.')
      }
      if (optionIds.some((id) => !Number.isInteger(id) || id <= 0)) {
        throw httpError(400, '옵션 정보가 올바르지 않습니다.')
      }

      const menuResult = await client.query(
        `SELECT id, name, price, stock_quantity
         FROM menus
         WHERE id = $1
         FOR UPDATE`,
        [menuId]
      )
      if (menuResult.rowCount === 0) {
        throw httpError(400, '존재하지 않는 메뉴입니다.')
      }

      const menu = menuResult.rows[0]
      if (Number(menu.stock_quantity) < quantity) {
        throw httpError(400, `${menu.name}의 재고가 부족합니다.`)
      }

      let selectedOptions = []
      if (optionIds.length > 0) {
        const optionResult = await client.query(
          `SELECT id, name, price
           FROM options
           WHERE menu_id = $1 AND id = ANY($2::int[])
           ORDER BY id ASC`,
          [menuId, optionIds]
        )
        if (optionResult.rowCount !== optionIds.length) {
          throw httpError(400, '유효하지 않은 옵션이 포함되어 있습니다.')
        }
        selectedOptions = optionResult.rows.map((option) => ({
          id: option.id,
          name: option.name,
          price: Number(option.price),
        }))
      }

      const unitPrice = Number(menu.price) + selectedOptions.reduce((sum, option) => sum + option.price, 0)
      const itemPrice = unitPrice * quantity
      totalPrice += itemPrice

      await client.query(
        `UPDATE menus
         SET stock_quantity = stock_quantity - $1,
             updated_at = NOW()
         WHERE id = $2`,
        [quantity, menu.id]
      )

      prepared.push({
        menu_id: menu.id,
        menu_name: menu.name,
        options: selectedOptions,
        quantity,
        item_price: itemPrice,
      })
    }

    const orderResult = await client.query(
      `INSERT INTO orders (total_price, status)
       VALUES ($1, '주문 접수')
       RETURNING id, total_price, status, created_at`,
      [totalPrice]
    )
    const order = orderResult.rows[0]

    const savedItems = []
    for (const item of prepared) {
      const inserted = await client.query(
        `INSERT INTO order_items (order_id, menu_id, menu_name, options, quantity, item_price)
         VALUES ($1, $2, $3, $4::jsonb, $5, $6)
         RETURNING id, order_id, menu_id, menu_name, options, quantity, item_price`,
        [order.id, item.menu_id, item.menu_name, JSON.stringify(item.options), item.quantity, item.item_price]
      )
      savedItems.push(mapOrderItem(inserted.rows[0]))
    }

    await client.query('COMMIT')
    res.status(201).json({
      id: order.id,
      total_price: Number(order.total_price),
      status: order.status,
      created_at: order.created_at,
      items: savedItems,
    })
  } catch (error) {
    await client.query('ROLLBACK')
    if (error.status) {
      return res.status(error.status).json({ error: error.message })
    }
    next(error)
  } finally {
    client.release()
  }
})

router.patch('/:id/status', async (req, res, next) => {
  const orderId = Number(req.params.id)
  const nextStatus = req.body?.status

  if (!Number.isInteger(orderId) || orderId <= 0) {
    return res.status(400).json({ error: '주문 id가 올바르지 않습니다.' })
  }
  if (!['제조 중', '제조 완료'].includes(nextStatus)) {
    return res.status(400).json({ error: '변경할 수 없는 주문 상태입니다.' })
  }

  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const current = await client.query(
      'SELECT id, status FROM orders WHERE id = $1 FOR UPDATE',
      [orderId]
    )
    if (current.rowCount === 0) {
      await client.query('ROLLBACK')
      return res.status(404).json({ error: '주문을 찾을 수 없습니다.' })
    }

    if (NEXT_STATUS[current.rows[0].status] !== nextStatus) {
      await client.query('ROLLBACK')
      return res.status(400).json({ error: '변경할 수 없는 주문 상태입니다.' })
    }

    const updated = await client.query(
      `UPDATE orders
       SET status = $1
       WHERE id = $2
       RETURNING id, total_price, status, created_at`,
      [nextStatus, orderId]
    )
    await client.query('COMMIT')
    res.json({
      ...updated.rows[0],
      total_price: Number(updated.rows[0].total_price),
    })
  } catch (error) {
    await client.query('ROLLBACK')
    next(error)
  } finally {
    client.release()
  }
})

export default router
