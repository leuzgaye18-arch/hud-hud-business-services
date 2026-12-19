import { useRef, type ReactNode } from 'react'

type Props = {
  /** Sur mobile, ouvre directement l'appareil photo. */
  appareilPhoto?: boolean
  className: string
  onImage: (image: File) => void
  onRefus: () => void
  children: ReactNode
}

export function ChoixImage({ appareilPhoto, className, onImage, onRefus, children }: Props) {
  const champ = useRef<HTMLInputElement>(null)
  return (
    <>
      <button type="button" className={className} onClick={() => champ.current?.click()}>
        {children}
      </button>
      <input
        ref={champ}
        type="file"
        hidden
        accept={appareilPhoto ? 'image/*' : 'image/jpeg,image/png'}
        capture={appareilPhoto ? 'environment' : undefined}
        onChange={(e) => {
          const image = e.target.files?.[0]
          e.target.value = ''
          if (image) (image.type.startsWith('image/') ? onImage : onRefus)(image)
        }}
      />
    </>
  )
}
