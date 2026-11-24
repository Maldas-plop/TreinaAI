
import { BadRequestException, UseGuards } from '@nestjs/common'
import { Args, Mutation, Query, Resolver } from '@nestjs/graphql'
import { AuthGuard, UsuarioAtual } from '../modules/auth/auth.guard'
import { CatalogoService } from '../modules/catalogo/catalogo.module'
import { MetricasService, Periodo } from '../modules/metricas/metricas.service'
import {
  AtualizarExerciciosInput, IniciarSessaoInput, SessaoInput,
} from '../modules/sessoes/sessoes.dto'
import { SessoesService } from '../modules/sessoes/sessoes.service'

@Resolver()
@UseGuards(AuthGuard)
export class TreinoResolver {
  constructor(
    private readonly catalogo: CatalogoService,
    private readonly sessoes: SessoesService,
    private readonly metricas: MetricasService,
  ) {}

  @Query()
  treinos(@UsuarioAtual() usuario: string) {
    return this.catalogo.listar(usuario)
  }

  @Query()
  async treino(
    @UsuarioAtual() usuario: string,
    @Args('id') id: string,
    @Args('versaoId') versao?: string,
  ) {
    if (!/^[1-9]\d{0,8}$/.test(id) || (versao && !/^[1-9]\d{0,8}:[1-9]\d{0,8}$/.test(versao))) {
      throw new BadRequestException('Treino ou versão inválida.')
    }
    const [treino] = await this.catalogo.listar(usuario, Number(id), versao)
    return treino ?? null
  }

  @Query()
  sessaoAtiva(@UsuarioAtual() usuario: string) {
    return this.sessoes.ativa(usuario)
  }

  @Query()
  historico(
    @UsuarioAtual() usuario: string,
    @Args('periodo') periodo: Periodo,
    @Args('fuso') fuso: string,
    @Args('first') first: number,
    @Args('after') after?: string,
  ) {
    return this.metricas.historico(usuario, periodo, fuso, first, after)
  }

  @Query()
  progressoSemanal(@UsuarioAtual() usuario: string, @Args('fuso') fuso: string) {
    return this.metricas.progresso(usuario, fuso)
  }

  @Query()
  relatorio(@UsuarioAtual() usuario: string, @Args('periodo') periodo: Periodo, @Args('fuso') fuso: string) {
    return this.metricas.relatorio(usuario, periodo, fuso)
  }

  @Mutation()
  iniciarSessao(@UsuarioAtual() usuario: string, @Args('input') dados: IniciarSessaoInput) {
    return this.sessoes.iniciar(usuario, dados)
  }

  @Mutation()
  atualizarExercicios(@UsuarioAtual() usuario: string, @Args('input') dados: AtualizarExerciciosInput) {
    return this.sessoes.atualizar(usuario, dados)
  }

  @Mutation()
  concluirSessao(@UsuarioAtual() usuario: string, @Args('input') dados: SessaoInput) {
    return this.sessoes.encerrar(usuario, dados, 'CONCLUIDA')
  }

  @Mutation()
  descartarSessao(@UsuarioAtual() usuario: string, @Args('input') dados: SessaoInput) {
    return this.sessoes.encerrar(usuario, dados, 'DESCARTADA')
  }
}
