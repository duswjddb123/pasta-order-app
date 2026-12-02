export function formatPrice(value) {
  return `${Number(value).toLocaleString('ko-KR')}원`
}

export function formatDate(value) {
  return new Date(value).toLocaleString('ko-KR', {
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  })
}

export function formatOptions(options) {
  if (!options || options.length === 0) return ''
  return options.map((option) => option.name).join(', ')
}

export function formatMenuLine(item) {
  const options = formatOptions(item.options)
  const optionText = options ? ` (${options})` : ''
  return `${item.menu_name || item.name}${optionText} x ${item.quantity}`
}

export function stockMeta(quantity) {
  if (quantity <= 0) return { label: '품절', level: 'out' }
  if (quantity < 5) return { label: '주의', level: 'warn' }
  return { label: '정상', level: 'ok' }
}
