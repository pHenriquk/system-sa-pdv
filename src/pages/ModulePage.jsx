import Icon from '../components/Icon.jsx'

const moduleDescriptions = {
  'Frente de Caixa': 'Realize vendas e acompanhe os caixas da sua loja.',
  Produtos: 'Cadastre e organize o catálogo de produtos da sua loja.',
  Estoque: 'Acompanhe entradas, saídas e níveis de estoque.',
  Categorias: 'Organize seus produtos em categorias.',
  Clientes: 'Mantenha as informações dos seus clientes organizadas.',
  Fornecedores: 'Consulte e gerencie seus fornecedores.',
  Compras: 'Acompanhe pedidos de compra e recebimentos.',
  Vendas: 'Consulte o histórico e os detalhes das vendas.',
  Financeiro: 'Visualize receitas, despesas e fluxo financeiro.',
  Relatórios: 'Acesse análises e relatórios da operação.',
  Usuários: 'Gerencie os acessos da equipe ao sistema.',
  Configurações: 'Personalize as preferências da sua loja.',
  Contrato: 'Preencha e assine digitalmente o contrato de prestação de serviços.',
}

function ModulePage({ title }) {
  return (
    <div className="module-page">
      <div className="module-page-heading">
        <div>
          <div className="eyebrow"><span className="live-dot" /> MÓDULO SYSTEM S.A.</div>
          <h1>{title}</h1>
          <p>{moduleDescriptions[title] || 'Acompanhe esta área da gestão da sua loja.'}</p>
        </div>
      </div>
      <section className="module-placeholder">
        <span className="module-placeholder-icon"><Icon name="box" size={24} /></span>
        <span className="module-status">PRÓXIMA ETAPA</span>
        <h2>Módulo em preparação</h2>
        <p>Esta área está pronta para receber as funcionalidades de {title.toLowerCase()}. Os recursos serão adicionados nas próximas etapas do projeto.</p>
        <div className="module-placeholder-footer"><Icon name="alert" size={15} /> Nenhuma operação é realizada nesta página demonstrativa.</div>
      </section>
    </div>
  )
}

export default ModulePage
