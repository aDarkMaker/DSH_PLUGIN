import { useSyncExternalStore, type ReactElement } from 'react'
import type { SkinBrand } from '../types.ts'
import { BRAND_LOGOS, brandLabel } from './brands.ts'
import type { ProfileSkinClientStore } from './store.ts'

export function BrandGlyph({ brand, size }: { readonly brand: SkinBrand; readonly size: number }): ReactElement {
  return (
    <span
      className="gps-brandGlyph"
      data-brand={brand}
      aria-hidden="true"
      style={{
        display: 'inline-flex',
        flex: 'none',
        alignItems: 'center',
        justifyContent: 'center',
        width: size,
        height: size,
        color: 'inherit',
      }}
      dangerouslySetInnerHTML={{ __html: BRAND_LOGOS[brand] }}
    />
  )
}

function useBrand(store: ProfileSkinClientStore): SkinBrand {
  const state = useSyncExternalStore(store.subscribe, store.getSnapshot)
  return state.skin?.brand ?? 'claude'
}

export function SidebarBrandMark({ store, size }: { readonly store: ProfileSkinClientStore; readonly size: number }): ReactElement {
  const brand = useBrand(store)
  return <BrandGlyph brand={brand} size={size} />
}

export function SidebarBrandName({ store }: { readonly store: ProfileSkinClientStore }): ReactElement {
  const brand = useBrand(store)
  return (
    <span className="gps-sidebarBrandName" data-brand={brand} style={{ display: 'inline-block', color: 'inherit', whiteSpace: 'nowrap' }}>
      {brandLabel(brand)}
    </span>
  )
}
