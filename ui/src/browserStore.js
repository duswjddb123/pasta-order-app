const STORAGE_KEY = 'forno-pasta-store-v1'

const NEXT_STATUS = {
  '주문 접수': '제조 중',
  '제조 중': '제조 완료',
}

function sampleState() {
  return {
    menus: [
      {
        id: 1,
        name: '봉골레 파스타',
        description: '조개와 마늘, 올리브유의 봉골레',
        price: 15000,
        image_url: '/vongole.jpg',
        stock_quantity: 10,
        options: [
          { id: 1, name: '치즈 추가', price: 1000 },
          { id: 2, name: '페퍼론치노 추가', price: 0 },
        ],
      },
      {
        id: 2,
        name: '로제 파스타',
        description: '새우가 올라간 부드러운 로제 파스타',
        price: 14000,
        image_url: '/rose.png',
        stock_quantity: 10,
        options: [
          { id: 3, name: '치즈 추가', price: 1000 },
          { id: 4, name: '페퍼론치노 추가', price: 0 },
        ],
      },
      {
        id: 3,
        name: '까르보나라 파스타',
        description: '베이컨과 치즈의 까르보나라',
        price: 13000,
        image_url: '/carbonara.png',
        stock_quantity: 10,
        options: [
          { id: 5, name: '치즈 추가', price: 1000 },
          { id: 6, name: '페퍼론치노 추가', price: 0 },
        ],
      },
    ],
    orders: [],
    nextOrderId: 1,
    nextItemId: 1,
  }
}

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return sampleState()
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed?.menus) || parsed.menus.length === 0) return sampleState()
    return parsed
  } catch {
    return sampleState()
  }
}

function save(state) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
}

function clone(value) {
  return JSON.parse(JSON.stringify(value))
}

function fail(message) {
  throw new Error(message)
}

export function fetchMenus() {
  const state = load()
  save(state)
  return Promise.resolve(clone(state.menus))
}

export function updateMenuStock(menuId, delta) {
  const id = Number(menuId)
  const change = Number(delta)
  if (!Number.isInteger(id) || id <= 0) return Promise.reject(new Error('메뉴 id가 올바르지 않습니다.'))
  if (!Number.isInteger(change) || change === 0) {
    return Promise.reject(new Error('재고 변경 값(delta)은 0이 아닌 정수여야 합니다.'))
  }

  const state = load()
  const menu = state.menus.find((item) => item.id === id)
  if (!menu) return Promise.reject(new Error('메뉴를 찾을 수 없습니다.'))
  if (menu.stock_quantity + change < 0) return Promise.reject(new Error('재고는 0개 미만이 될 수 없습니다.'))

  menu.stock_quantity += change
  save(state)
  return Promise.resolve({ id: menu.id, name: menu.name, stock_quantity: menu.stock_quantity })
}

export function fetchOrders() {
  const state = load()
  const orders = [...state.orders].sort((a, b) => {
    const time = new Date(b.created_at) - new Date(a.created_at)
    if (time !== 0) return time
    return b.id - a.id
  })
  return Promise.resolve(clone(orders))
}

export function createOrder(payload) {
  const items = payload?.items
  if (!Array.isArray(items) || items.length === 0) {
    return Promise.reject(new Error('주문 항목이 없습니다.'))
  }

  const state = load()
  const prepared = []
  let totalPrice = 0

  try {
    for (const item of items) {
      const menuId = Number(item.menu_id)
      const quantity = Number(item.quantity)
      const optionIds = [...new Set((item.option_ids || []).map(Number))]

      if (!Number.isInteger(menuId) || menuId <= 0 || !Number.isInteger(quantity) || quantity <= 0) {
        fail('주문 항목이 올바르지 않습니다.')
      }
      if (optionIds.some((id) => !Number.isInteger(id) || id <= 0)) {
        fail('옵션 정보가 올바르지 않습니다.')
      }

      const menu = state.menus.find((entry) => entry.id === menuId)
      if (!menu) fail('존재하지 않는 메뉴입니다.')
      if (menu.stock_quantity < quantity) fail(`${menu.name}의 재고가 부족합니다.`)

      const selectedOptions = optionIds.map((optionId) => menu.options.find((option) => option.id === optionId))
      if (selectedOptions.some((option) => !option)) fail('유효하지 않은 옵션이 포함되어 있습니다.')
      selectedOptions.sort((a, b) => a.id - b.id)

      const unitPrice = menu.price + selectedOptions.reduce((sum, option) => sum + option.price, 0)
      const itemPrice = unitPrice * quantity
      totalPrice += itemPrice
      menu.stock_quantity -= quantity

      prepared.push({
        menu_id: menu.id,
        menu_name: menu.name,
        options: selectedOptions.map((option) => ({ id: option.id, name: option.name, price: option.price })),
        quantity,
        item_price: itemPrice,
      })
    }
  } catch (error) {
    return Promise.reject(error)
  }

  const order = {
    id: state.nextOrderId,
    total_price: totalPrice,
    status: '주문 접수',
    created_at: new Date().toISOString(),
    items: prepared.map((item) => {
      const saved = {
        id: state.nextItemId,
        order_id: state.nextOrderId,
        ...item,
      }
      state.nextItemId += 1
      return saved
    }),
  }
  state.nextOrderId += 1
  state.orders.push(order)
  save(state)
  return Promise.resolve(clone(order))
}

export function updateOrderStatus(orderId, status) {
  const id = Number(orderId)
  if (!Number.isInteger(id) || id <= 0) return Promise.reject(new Error('주문 id가 올바르지 않습니다.'))
  if (!['제조 중', '제조 완료'].includes(status)) {
    return Promise.reject(new Error('변경할 수 없는 주문 상태입니다.'))
  }

  const state = load()
  const order = state.orders.find((item) => item.id === id)
  if (!order) return Promise.reject(new Error('주문을 찾을 수 없습니다.'))
  if (NEXT_STATUS[order.status] !== status) {
    return Promise.reject(new Error('변경할 수 없는 주문 상태입니다.'))
  }

  order.status = status
  save(state)
  return Promise.resolve({
    id: order.id,
    total_price: order.total_price,
    status: order.status,
    created_at: order.created_at,
  })
}
