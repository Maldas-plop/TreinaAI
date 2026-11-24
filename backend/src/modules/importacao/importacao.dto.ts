
import { Type } from 'class-transformer'
import {
  ArrayMaxSize, ArrayUnique, Equals, IsArray, IsISO8601, IsIn, IsInt, IsOptional,
  IsString, Length, Matches, Max, Min, ValidateNested,
} from 'class-validator'
import { PerfilPatch } from '../perfil/perfil.dto'

const idLocal = /^(?:n:[0-9]{1,16}|[a-zA-Z0-9_-]{16,80})$/

class HistoricoLocal {
  @Matches(idLocal)
  id!: string

  @IsInt()
  @Min(1)
  @IsOptional()
  @Max(2_147_483_647)
  treinoId?: number | null

  @IsString()
  @Length(1, 150)
  nome!: string

  @IsISO8601({ strict: true })
  @Matches(/(?:Z|[+-]\d{2}:\d{2})$/)
  termino!: string

  @IsOptional()
  @IsISO8601({ strict: true })
  @Matches(/(?:Z|[+-]\d{2}:\d{2})$/)
  inicio?: string | null

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(Number.MAX_SAFE_INTEGER)
  duracaoMs?: number | null

  @IsInt()
  @Min(0)
  @Max(1000)
  concluidos!: number

  @IsInt()
  @Min(0)
  @Max(1000)
  total!: number
}

class SessaoLocal {
  @Matches(idLocal)
  id!: string

  @IsInt()
  @Min(1)
  @Max(2_147_483_647)
  treinoId!: number

  @IsISO8601({ strict: true })
  @Matches(/(?:Z|[+-]\d{2}:\d{2})$/)
  inicio!: string

  @IsArray()
  @ArrayMaxSize(100)
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(0, { each: true })
  posicoes!: number[]
}

export class ImportacaoDados {
  @Equals(true)
  consentimento!: true

  @IsOptional()
  @ValidateNested()
  @Type(() => PerfilPatch)
  perfil?: PerfilPatch

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => HistoricoLocal)
  historico?: HistoricoLocal[]

  @IsOptional()
  @ValidateNested()
  @Type(() => SessaoLocal)
  ativa?: SessaoLocal
}

export class ConfirmarImportacao extends ImportacaoDados {
  @Matches(/^[a-zA-Z0-9_-]{16,100}$/)
  chave!: string

  @IsOptional()
  @IsInt()
  @Min(0)
  versaoPerfil?: number

  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(11)
  @IsIn([
    'nome', 'idade', 'pesoKg', 'objetivo', 'nivel', 'localTreino',
    'diasTreino', 'tempoTreino', 'equipamentos', 'limitacoes', 'fuso',
  ], { each: true })
  substituir?: string[]
}
