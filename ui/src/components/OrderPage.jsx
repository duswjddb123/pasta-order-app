import { useEffect, useMemo, useState } from 'react'
import { createOrder, fetchMenus } from '../api.js'
import { formatOptions, formatPrice } from '../format.js'
import MenuImage from './MenuImage.jsx'

function unitPrice(item) {
  return item.basePrice + item.options.reduce((sum, option) => sum + option.price, 0)
}

export default function OrderPage() {
  const [menus, setMenus] = useState([])
  const [selected, setSelected] = useState({})
  const [cart, setCart] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [ordering, setOrdering] = useState(false)

  async function loadMenus() {
    const data = await fetchMenus()
    setMenus(data)
    setError('')
    return data
  }

  useEffect(() => {
    loadMenus()
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))
  }, [])

  const total = useMemo(
    () => cart.reduce((sum, item) => sum + unitPrice(item) * item.quantity, 0),
    [cart]
  )

  function cartQuantityOf(menuId) {
    return cart.filter((item) => item.menuId === menuId).reduce((sum, item) => sum + item.quantity, 0)
  }

  function toggleOption(menuId, optionId) {
    setSelected((prev) => {
      const current = prev[menuId] || []
      const next = current.includes(optionId)
        ? current.filter((id) => id !== optionId)
        : [...current, optionId]
      return { ...prev, [menuId]: next }
    })
  }

  function addToCart(menu) {
    if (menu.stock_quantity <= 0) return
    if (cartQuantityOf(menu.id) + 1 > menu.stock_quantity) {
      alert('재고가 부족합니다.')
      return
    }

    const optionIds = [...(selected[menu.id] || [])].sort((a, b) => a - b)
    const key = `${menu.id}:${optionIds.join(',')}`
    const options = menu.options.filter((option) => optionIds.includes(option.id))

    setCart((prev) => {
      const index = prev.findIndex((item) => item.key === key)
      if (index >= 0) {
        return prev.map((item) =>
          item.key === key ? { ...item, quantity: item.quantity + 1 } : item
        )
      }
      return [
        ...prev,
        {
          key,
          menuId: menu.id,
          name: menu.name,
          basePrice: menu.price,
          options,
          quantity: 1,
        },
      ]
    })
  }

  function changeQuantity(key, delta) {
    const target = cart.find((item) => item.key === key)
    if (!target) return

    const nextQuantity = target.quantity + delta
    if (nextQuantity <= 0) {
      setCart((prev) => prev.filter((item) => item.key !== key))
      return
    }

    const menu = menus.find((item) => item.id === target.menuId)
    const others = cart
      .filter((item) => item.menuId === target.menuId && item.key !== key)
      .reduce((sum, item) => sum + item.quantity, 0)
    if (menu && others + nextQuantity > menu.stock_quantity) {
      alert('재고가 부족합니다.')
      return
    }

    setCart((prev) =>
      prev.map((item) => (item.key === key ? { ...item, quantity: nextQuantity } : item))
    )
  }

  async function submitOrder() {
    if (cart.length === 0 || ordering) return
    setOrdering(true)
    try {
      await createOrder({
        items: cart.map((item) => ({
          menu_id: item.menuId,
          quantity: item.quantity,
          option_ids: item.options.map((option) => option.id),
        })),
      })
      alert('주문이 성공적으로 완료되었습니다!')
      setCart([])
      await loadMenus()
    } catch (err) {
      alert(err.message)
      try {
        await loadMenus()
      } catch (loadError) {
        setError(loadError.message)
      }
    } finally {
      setOrdering(false)
    }
  }

  return (
    <div className="order-page">
      {error && <p className="banner">{error}</p>}
      <section className="menu-grid" aria-label="메뉴 목록">
        {loading && <p className="muted">메뉴를 불러오는 중입니다.</p>}
        {!loading && menus.length === 0 && !error && <p className="muted">등록된 메뉴가 없습니다.</p>}
        {menus.map((menu) => {
          const soldOut = menu.stock_quantity <= 0
          return (
            <article className="card menu-card" key={menu.id}>
              <MenuImage src={menu.image_url} alt={menu.name} />
              <div className="menu-body">
                <div className="menu-title-row">
                  <h2 className="menu-name">{menu.name}</h2>
                  <span className="menu-price">{formatPrice(menu.price)}</span>
                </div>
                <p className="menu-desc">{menu.description}</p>
                <div className="options">
                  {menu.options.map((option) => (
                    <label className="option" key={option.id}>
                      <input
                        type="checkbox"
                        checked={(selected[menu.id] || []).includes(option.id)}
                        onChange={() => toggleOption(menu.id, option.id)}
                      />
                      <span>
                        {option.name} (+{option.price.toLocaleString('ko-KR')}원)
                      </span>
                    </label>
                  ))}
                </div>
                <button
                  type="button"
                  className="btn-primary btn-block"
                  disabled={soldOut}
                  onClick={() => addToCart(menu)}
                >
                  {soldOut ? '품절' : '담기'}
                </button>
              </div>
            </article>
          )
        })}
      </section>

      <section className="card cart" aria-label="장바구니">
        <h2 className="section-title">장바구니</h2>
        <div className="cart-body">
          <div className="cart-items">
            {cart.length === 0 && <p className="muted">장바구니가 비어 있습니다.</p>}
            {cart.map((item) => {
              const optionText = formatOptions(item.options)
              return (
                <div className="cart-item" key={item.key}>
                  <span className="cart-item-name">
                    {item.name}
                    {optionText ? ` (${optionText})` : ''}
                  </span>
                  <span className="cart-item-price">{formatPrice(unitPrice(item) * item.quantity)}</span>
                  <div className="qty">
                    <button type="button" onClick={() => changeQuantity(item.key, -1)} aria-label="수량 감소">
                      -
                    </button>
                    <span>{item.quantity}</span>
                    <button type="button" onClick={() => changeQuantity(item.key, 1)} aria-label="수량 증가">
                      +
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
          <div className="summary">
            <div className="summary-total">
              <span>총 금액</span>
              <strong className="summary-amount">{formatPrice(total)}</strong>
            </div>
            <button
              type="button"
              className="btn-primary btn-order"
              disabled={cart.length === 0 || ordering}
              onClick={submitOrder}
            >
              주문하기
            </button>
          </div>
        </div>
      </section>
    </div>
  )
}
