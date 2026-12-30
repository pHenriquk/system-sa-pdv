import { useEffect, useRef, useState } from 'react'
import Icon from './Icon.jsx'

const searchablePages = [
  'Dashboard', 'Frente de Caixa', 'Produtos', 'Estoque', 'Categorias',
  'Clientes', 'Fornecedores', 'Compras', 'Vendas', 'Financeiro',
  'Relatórios', 'Usuários', 'Configurações',
]

function Topbar({ activePage, onNavigate, collapsed, onToggleSidebar, onOpenMobileMenu }) {
  const [query, setQuery] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const searchRef = useRef(null)
  const results = query.trim()
    ? searchablePages.filter((page) => page.toLowerCase().includes(query.trim().toLowerCase()))
    : []

  useEffect(() => {
    function handleOutsideClick(event) {
      if (!searchRef.current?.contains(event.target)) setSearchOpen(false)
    }

    function handleSearchShortcut(event) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        searchRef.current?.querySelector('input')?.focus()
        setSearchOpen(true)
      }
    }

    document.addEventListener('mousedown', handleOutsideClick)
    document.addEventListener('keydown', handleSearchShortcut)
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick)
      document.removeEventListener('keydown', handleSearchShortcut)
    }
  }, [])

  function choosePage(page) {
    onNavigate(page)
    setQuery('')
    setSearchOpen(false)
  }

  return (
    <header className="topbar">
      <div className="topbar-leading">
        <button
          type="button"
          className="icon-button mobile-menu-button"
          aria-label="Abrir menu"
          onClick={onOpenMobileMenu}
        >
          <Icon name="menu" />
        </button>
        <button
          type="button"
          className="icon-button desktop-menu-button"
          aria-label={collapsed ? 'Expandir menu lateral' : 'Recolher menu lateral'}
          onClick={onToggleSidebar}
        >
          <Icon name="menu" />
        </button>
        <div className="breadcrumbs"><span>Painel</span><Icon name="chevron" size={14} /><strong>{activePage}</strong></div>
      </div>

      <div className="topbar-actions">
        <div className="global-search" ref={searchRef}>
          <Icon name="search" size={18} />
          <input
            type="search"
            aria-label="Buscar módulos"
            placeholder="Buscar módulos..."
            value={query}
            onFocus={() => setSearchOpen(true)}
            onChange={(event) => {
              setQuery(event.target.value)
              setSearchOpen(true)
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && results.length) choosePage(results[0])
              if (event.key === 'Escape') setSearchOpen(false)
            }}
          />
          <kbd>Ctrl K</kbd>
          {searchOpen && query.trim() && (
            <div className="search-results">
              {results.length ? results.map((page) => (
                <button type="button" key={page} onClick={() => choosePage(page)}>
                  <Icon name="search" size={16} /><span>{page}</span><Icon name="chevron" size={14} />
                </button>
              )) : <p>Nenhum módulo encontrado</p>}
            </div>
          )}
        </div>
        <span className="topbar-divider" />
        <span className="today-label"><Icon name="calendar" size={16} />{new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' })}</span>
        <span className="icon-button notification-button" role="img" aria-label="Indicador visual de notificações de exemplo">
          <Icon name="bell" size={19} /><span />
        </span>
      </div>
    </header>
  )
}

export default Topbar
