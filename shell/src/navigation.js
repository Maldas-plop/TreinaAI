import { ChartNoAxesCombined, Dumbbell, House, TrendingUp, UserRound } from 'lucide-react'

export const paginas = [
  { id: 'inicio', nome: 'Início', Icone: House },
  { id: 'treinos', nome: 'Treinos', Icone: Dumbbell },
  { id: 'progresso', nome: 'Progresso', Icone: TrendingUp },
  { id: 'relatorios', nome: 'Relatórios', Icone: ChartNoAxesCombined },
  { id: 'perfil', nome: 'Perfil', Icone: UserRound },
]

export function linkPagina(pagina) {
  return '#/' + pagina
}

export function paginaAtual() {
  if (window.location.hash === '#/login') return 'login'
  if (window.location.hash === '#/cadastro') return 'cadastro'
  return paginas.find(({ id }) => linkPagina(id) === window.location.hash)?.id ?? 'inicio'
}

export function observarPagina(atualizar) {
  window.addEventListener('hashchange', atualizar)

  return () => {
    window.removeEventListener('hashchange', atualizar)
  }
}
