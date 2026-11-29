import { ApiProperty } from '@nestjs/swagger'
import { Equals, IsBoolean, IsIn, IsOptional } from 'class-validator'

export class TriagemDto {
  @ApiProperty({ example: true, description: 'Confirma que a triagem preventiva foi lida.' })
  @IsBoolean()
  confirmouLeitura!: boolean

  @ApiProperty({ example: false, description: 'Dor no peito durante repouso ou esforço.' })
  @IsBoolean()
  dorNoPeito!: boolean

  @ApiProperty({ example: false, description: 'Desmaio ou perda recente de consciência.' })
  @IsBoolean()
  desmaios!: boolean

  @ApiProperty({ example: false, description: 'Tontura importante ou recorrente.' })
  @IsBoolean()
  tonturaImportante!: boolean

  @ApiProperty({ example: false, description: 'Lesão atual que afete a atividade física.' })
  @IsBoolean()
  lesaoAtual!: boolean

  @ApiProperty({ example: false, description: 'Condição de saúde que possa exigir orientação profissional.' })
  @IsBoolean()
  condicaoDeSaude!: boolean

  @ApiProperty({ example: false, description: 'Restrição médica informada pelo usuário.' })
  @IsBoolean()
  restricaoMedica!: boolean
}

export class GerarPlanoDto {
  @ApiProperty({ example: true, description: 'Consentimento explícito para enviar preferências não identificáveis ao Gemini.' })
  @Equals(true)
  consentimentoDadosNaoIdentificaveis!: true

  @ApiProperty({ example: 8, enum: [4, 8, 12], required: false })
  @IsOptional()
  @IsIn([4, 8, 12])
  duracaoSemanas?: 4 | 8 | 12
}
