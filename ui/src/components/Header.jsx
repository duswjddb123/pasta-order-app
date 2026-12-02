export default function Header({ tab, onChange }) {
  return (
    <header className="header">
      <div className="header-inner">
        <div className="brand">GOPASTA</div>
        <nav className="nav" aria-label="주요 메뉴">
          <button
            type="button"
            className={tab === 'order' ? 'nav-btn active' : 'nav-btn'}
            onClick={() => onChange('order')}
          >
            주문하기
          </button>
          <button
            type="button"
            className={tab === 'admin' ? 'nav-btn active' : 'nav-btn'}
            onClick={() => onChange('admin')}
          >
            관리자
          </button>
        </nav>
      </div>
    </header>
  )
}
