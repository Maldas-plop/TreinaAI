
import { GraphQLError, Kind, type SelectionSetNode, type ValidationRule } from 'graphql'

export const limitarConsulta: ValidationRule = (contexto) => ({
  OperationDefinition(operacao) {
    let custo = 0

    function percorrer(selecao: SelectionSetNode, profundidade: number): boolean {
      if (profundidade > 10) return false

      for (const item of selecao.selections) {
        custo += 1
        if (custo > 200) return false

        if (item.kind === Kind.FRAGMENT_SPREAD) {
          const fragmento = contexto.getFragment(item.name.value)
          if (fragmento && !percorrer(fragmento.selectionSet, profundidade + 1)) return false
        } else if (item.selectionSet && !percorrer(item.selectionSet, profundidade + 1)) {
          return false
        }
      }
      return true
    }

    if (!percorrer(operacao.selectionSet, 1)) {
      contexto.reportError(new GraphQLError('A consulta ultrapassa os limites permitidos.'))
    }
  },
})
