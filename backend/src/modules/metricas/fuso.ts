
import { BadRequestException } from '@nestjs/common'

export function fusoValido(fuso: string) {
  try {
    if (typeof fuso !== 'string' || fuso.length > 80 || /^[+-]/.test(fuso)) {
      throw new Error()
    }
    return new Intl.DateTimeFormat('en', { timeZone: fuso }).resolvedOptions().timeZone
  } catch {
    throw new BadRequestException('Informe um fuso horário IANA válido.')
  }
}
