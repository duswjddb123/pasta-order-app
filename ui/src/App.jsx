import { useState } from 'react'
import Header from './components/Header.jsx'
import OrderPage from './components/OrderPage.jsx'
import AdminPage from './components/AdminPage.jsx'

export default function App() {
  const [tab, setTab] = useState('order')

  return (
    <div className="app">
      <Header tab={tab} onChange={setTab} />
      <main className="main">
        {tab === 'order' ? <OrderPage /> : <AdminPage />}
      </main>
    </div>
  )
}
