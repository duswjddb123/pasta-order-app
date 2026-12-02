import * as browserStore from './browserStore.js'

const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3001/api'
const useBrowserStore = import.meta.env.PROD

async function request(path, options = {}) {
  let response
  try {
    response = await fetch(`${API_BASE}${path}`, {
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
      ...options,
    })
  } catch {
    throw new Error('서버에 연결할 수 없습니다.')
  }

  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    throw new Error(data.error || '요청에 실패했습니다.')
  }
  return data
}

function normalizeMenu(menu) {
  return {
    ...menu,
    price: Number(menu.price),
    stock_quantity: Number(menu.stock_quantity),
    options: (menu.options || []).map((option) => ({
      ...option,
      price: Number(option.price),
    })),
  }
}

function normalizeOrder(order) {
  return {
    ...order,
    total_price: Number(order.total_price),
    items: (order.items || []).map((item) => ({
      ...item,
      quantity: Number(item.quantity),
      item_price: Number(item.item_price),
      options: item.options || [],
    })),
  }
}

export function fetchMenus() {
  if (useBrowserStore) return browserStore.fetchMenus()
  return request('/menus').then((menus) => menus.map(normalizeMenu))
}

export function updateMenuStock(menuId, delta) {
  if (useBrowserStore) return browserStore.updateMenuStock(menuId, delta)
  return request(`/menus/${menuId}/stock`, {
    method: 'PATCH',
    body: JSON.stringify({ delta }),
  })
}

export function fetchOrders() {
  if (useBrowserStore) return browserStore.fetchOrders()
  return request('/orders').then((orders) => orders.map(normalizeOrder))
}

export function createOrder(payload) {
  if (useBrowserStore) return browserStore.createOrder(payload)
  return request('/orders', {
    method: 'POST',
    body: JSON.stringify(payload),
  }).then(normalizeOrder)
}

export function updateOrderStatus(orderId, status) {
  if (useBrowserStore) return browserStore.updateOrderStatus(orderId, status)
  return request(`/orders/${orderId}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  })
}
