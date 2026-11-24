
import { ArrayMaxSize, ArrayUnique, IsArray, IsInt, IsUUID, Matches, Max, Min } from 'class-validator'

export class IniciarSessaoInput {
  @IsInt()
  @Min(1)
  treinoId!: number

  @Matches(/^[a-zA-Z0-9_-]{16,80}$/)
  clienteSessaoId!: string
}

export class SessaoInput {
  @IsUUID()
  sessaoId!: string

  @IsInt()
  @Min(1)
  revisao!: number
}

export class AtualizarExerciciosInput extends SessaoInput {
  @IsArray()
  @ArrayMaxSize(100)
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(0, { each: true })
  @Max(999, { each: true })
  posicoes!: number[]
}
