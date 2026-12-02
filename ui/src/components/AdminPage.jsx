import { useEffect, useMemo, useState } from 'react'
import { fetchMenus, fetchOrders, updateMenuStock, updateOrderStatus } from '../api.js'
import { formatDate, formatMenuLine, formatPrice, stockMeta } from '../format.js'

const STATUS_ACTION = {
  '주문 접수': { label: '제조 시작', next: '제조 중' },
  '제조 중': { label: '제조 완료', next: '제조 완료' },
}

export default function AdminPage() {
  const [menus, setMenus] = useState([])
  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [pendingStock, setPendingStock] = useState(null)
  const [pendingOrder, setPendingOrder] = useState(null)

  async function load() {
    const [menuData, orderData] = await Promise.all([fetchMenus(), fetchOrders()])
    setMenus(menuData)
    setOrders(orderData)
    setError('')
  }

  useEffect(() => {
    let mounted = true
    load()
      .catch((err) => {
        if (mounted) setError(err.message)
      })
      .finally(() => {
        if (mounted) setLoading(false)
      })

    const timer = setInterval(() => {
      load().catch((err) => {
        if (mounted) setError(err.message)
      })
    }, 5000)

    return () => {
      mounted = false
      clearInterval(timer)
    }
  }, [])

  const counts = useMemo(
    () => ({
      total: orders.length,
      received: orders.filter((order) => order.status === '주문 접수').length,
      making: orders.filter((order) => order.status === '제조 중').length,
      done: orders.filter((order) => order.status === '제조 완료').length,
    }),
    [orders]
  )

  async function adjustStock(menuId, delta) {
    if (pendingStock) return
    setPendingStock(menuId)
    try {
      await updateMenuStock(menuId, delta)
      await load()
    } catch (err) {
      alert(err.message)
    } finally {
      setPendingStock(null)
    }
  }

  async function advanceStatus(order) {
    const action = STATUS_ACTION[order.status]
    if (!action || pendingOrder) return
    setPendingOrder(order.id)
    try {
      await updateOrderStatus(order.id, action.next)
      await load()
    } catch (err) {
      alert(err.message)
    } finally {
      setPendingOrder(null)
    }
  }

  const stats = [
    { label: '총 주문', value: counts.total },
    { label: '주문 접수', value: counts.received },
    { label: '제조 중', value: counts.making },
    { label: '제조 완료', value: counts.done },
  ]

  return (
    <div className="admin">
      {error && <p className="banner">{error}</p>}

      <section className="card section">
        <h2 className="section-title">관리자 대시보드</h2>
        <div className="dash-grid">
          {stats.map((stat) => (
            <div className="stat" key={stat.label}>
              <div className="stat-label">{stat.label}</div>
              <div className="stat-value">{loading || (error && orders.length === 0) ? '-' : stat.value}</div>
            </div>
          ))}
        </div>
      </section>

      <section className="card section">
        <h2 className="section-title">재고 현황</h2>
        {loading && <p className="muted">재고를 불러오는 중입니다.</p>}
        <div className="stock-grid">
          {menus.map((menu) => {
            const meta = stockMeta(menu.stock_quantity)
            return (
              <article className="stock-card" key={menu.id}>
                <div className="stock-card-top">
                  <strong>{menu.name}</strong>
                  <span className="stock-qty">{menu.stock_quantity}개</span>
                  <span className={`badge badge-${meta.level}`}>{meta.label}</span>
                </div>
                <div className="stock-actions">
                  <button
                    type="button"
                    onClick={() => adjustStock(menu.id, -1)}
                    disabled={menu.stock_quantity <= 0 || pendingStock === menu.id}
                    aria-label={`${menu.name} 재고 감소`}
                  >
                    -
                  </button>
                  <button
                    type="button"
                    onClick={() => adjustStock(menu.id, 1)}
                    disabled={pendingStock === menu.id}
                    aria-label={`${menu.name} 재고 증가`}
                  >
                    +
                  </button>
                </div>
              </article>
            )
          })}
        </div>
      </section>

      <section className="card section">
        <h2 className="section-title">주문 현황</h2>
        {loading && <p className="muted">주문을 불러오는 중입니다.</p>}
        {!loading && !error && orders.length === 0 && <p className="muted">접수된 주문이 없습니다.</p>}
        <div className="order-list">
          {orders.map((order) => {
            const action = STATUS_ACTION[order.status]
            return (
              <article className="order-row" key={order.id}>
                <div className="order-info">
                  <div className="order-date">{formatDate(order.created_at)}</div>
                  <div className="order-menus">
                    {order.items.map((item) => formatMenuLine(item)).join(', ')}
                  </div>
                </div>
                <div className="order-side">
                  <strong className="order-price">{formatPrice(order.total_price)}</strong>
                  {action ? (
                    <button
                      type="button"
                      className="btn-status"
                      disabled={pendingOrder === order.id}
                      onClick={() => advanceStatus(order)}
                    >
                      {action.label}
                    </button>
                  ) : (
                    <span className="badge badge-done">제조 완료</span>
                  )}
                </div>
              </article>
            )
          })}
        </div>
      </section>
    </div>
  )
}
