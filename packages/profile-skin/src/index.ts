import os from 'node:os'
import path from 'node:path'
import type { Context } from '@deepseek-ai/cordis'
import { TypertRemoteService, Remote } from '@deepseek-ai/dsh-typert-protocol'
import type { SaveSkinRequest, SkinResult } from './types.ts'
import { ProfileSkinStore } from './store.ts'

declare module '@deepseek-ai/cordis' {
  interface Context {
    profileSkin: ProfileSkinService
  }
}

export class ProfileSkinService extends TypertRemoteService {
  private readonly store: ProfileSkinStore

  constructor(ctx: Context) {
    super(ctx, 'profileSkin')
    const home = process.env.DSH_HOME?.trim() || path.join(os.homedir(), '.dsh')
    this.store = new ProfileSkinStore(path.join(home, 'plugin-data', 'profile-skin'))
  }

  @Remote('readSkin')
  readSkin(): Promise<SkinResult> {
    return this.store.get()
  }

  @Remote('writeSkin')
  writeSkin(request: SaveSkinRequest): Promise<SkinResult> {
    return this.store.save(request)
  }

  @Remote('clearSkin')
  clearSkin(): Promise<SkinResult> {
    return this.store.reset()
  }
}

export type * from './types.ts'

export default ProfileSkinService
