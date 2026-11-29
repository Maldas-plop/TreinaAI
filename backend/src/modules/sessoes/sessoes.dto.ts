import { Type } from 'class-transformer'
import { ApiHideProperty, ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator'

export class IniciarSessaoInput {
  @ApiProperty({ example: 12, minimum: 1 })
  @IsInt()
  @Min(1)
  treinoId!: number

  @ApiProperty({ example: 'a1b2c3d4-e5f6-7890-abcd-ef0123456789' })
  @Matches(/^[a-zA-Z0-9_-]{16,80}$/)
  clienteSessaoId!: string
}

export class SessaoInput {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  sessaoId!: string

  @ApiProperty({ example: 1, minimum: 1 })
  @IsInt()
  @Min(1)
  revisao!: number
}

export class AtualizarExerciciosInput extends SessaoInput {
  @ApiProperty({ type: [Number], example: [0, 1, 2] })
  @IsArray()
  @ArrayMaxSize(100)
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(0, { each: true })
  @Max(999, { each: true })
  posicoes!: number[]
}

export class SerieDesempenhoInput {
  @ApiProperty({ example: 1, minimum: 1, maximum: 12 })
  @IsInt()
  @Min(1)
  @Max(12)
  numero!: number

  @ApiPropertyOptional({ example: 10, minimum: 0, maximum: 100 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  repeticoesRealizadas?: number | null

  @ApiPropertyOptional({ example: 12.5, minimum: 0, maximum: 1000 })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(1000)
  cargaKg?: number | null

  @ApiPropertyOptional({ example: 45, description: 'Usado em exercícios prescritos por duração.' })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(7200)
  duracaoRealizadaSegundos?: number | null

  @ApiPropertyOptional({ example: 7, minimum: 1, maximum: 10 })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 1 })
  @Min(1)
  @Max(10)
  rpe?: number | null

  @ApiPropertyOptional({ example: 3, minimum: 0, maximum: 10 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10)
  rir?: number | null

  @ApiPropertyOptional({ example: 2, minimum: 1, maximum: 5 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(5)
  dificuldade?: number | null

  @ApiProperty({ example: true })
  @IsBoolean()
  concluida!: boolean

  @ApiProperty({ example: false })
  @IsBoolean()
  dor!: boolean
}

export class RegistrarDesempenhoInput {
  @ApiHideProperty()
  @IsOptional()
  @IsUUID()
  sessaoId!: string

  @ApiProperty({ example: 0, minimum: 0 })
  @IsInt()
  @Min(0)
  @Max(999)
  posicao!: number

  @ApiProperty({ type: [SerieDesempenhoInput] })
  @IsArray()
  @ArrayMaxSize(12)
  @ValidateNested({ each: true })
  @Type(() => SerieDesempenhoInput)
  series!: SerieDesempenhoInput[]
}

export class AvaliarSessaoInput {
  @ApiHideProperty()
  @IsOptional()
  @IsUUID()
  sessaoId!: string

  @ApiPropertyOptional({ example: 4, minimum: 1, maximum: 5 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(5)
  avaliacao?: number | null

  @ApiPropertyOptional({ example: 4, minimum: 1, maximum: 5 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(5)
  recuperacao?: number | null

  @ApiProperty({ example: false })
  @IsBoolean()
  dor!: boolean

  @ApiPropertyOptional({ example: 'Relato opcional; armazenado cifrado.' })
  @IsOptional()
  @IsString()
  @MaxLength(800)
  desconforto?: string | null
}
