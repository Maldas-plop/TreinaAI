
import {
  ArrayMaxSize, ArrayUnique, IsArray, IsIn, IsInt, IsNumber, IsOptional,
  IsString, Length, Max, MaxLength, Min, ValidateIf,
} from 'class-validator'

export const equipamentos = {
  halteres: 'Halteres',
  elasticos: 'Elásticos',
  colchonete: 'Colchonete',
  barra_fixa: 'Barra fixa',
  aparelhos: 'Aparelhos de academia',
  barra: 'Barra olímpica',
  anilhas: 'Anilhas',
  banco: 'Banco de musculação',
  polia: 'Polias e cabos',
  cardio_maquina: 'Equipamento cardiovascular',
  cadeira: 'Cadeira firme',
} as const

export class PerfilPatch {
  @IsOptional()
  @IsString()
  @Length(1, 100)
  nome?: string | null

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(120)
  idade?: number | null

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(300)
  pesoKg?: number | null

  @IsOptional()
  @IsIn(['emagrecimento', 'hipertrofia', 'condicionamento', 'saude'])
  objetivo?: string | null

  @IsOptional()
  @IsIn(['iniciante', 'intermediario', 'avancado'])
  nivel?: string | null

  @IsOptional()
  @IsIn(['casa', 'academia', 'ar_livre', 'ambos'])
  localTreino?: string | null

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(7)
  diasTreino?: number | null

  @IsOptional()
  @IsIn([15, 30, 45, 60, 90])
  tempoTreino?: number | null

  @ValidateIf((_objeto, valor) => valor !== undefined)
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(11)
  @IsIn(Object.keys(equipamentos), { each: true })
  equipamentos?: string[]

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  limitacoes?: string | null

  @IsOptional()
  @IsString()
  @MaxLength(80)
  fuso?: string | null
}
