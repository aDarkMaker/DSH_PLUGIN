import type { Context } from '@deepseek-ai/cordis'
import { Remote, TypertRemoteService } from '@deepseek-ai/dsh-typert-protocol'
import { formatWithPrettier } from './prettier-format.ts'
import type { IdePrettierFormatRequest, IdePrettierFormatResult } from './types.ts'

export type * from './types.ts'

declare module '@deepseek-ai/cordis' {
  interface Context {
    idePrettier: IdePrettierService
  }
}

export class IdePrettierService extends TypertRemoteService {
  constructor(ctx: Context) {
    super(ctx, 'idePrettier')
  }

  @Remote('prettierFormat')
  format(request: IdePrettierFormatRequest, signal: AbortSignal): Promise<IdePrettierFormatResult> {
    return formatWithPrettier(request, signal)
  }
}

export default IdePrettierService
