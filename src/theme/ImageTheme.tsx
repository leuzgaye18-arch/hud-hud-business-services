type Props = { clair: string; sombre: string; alt?: string; className?: string }

/** Visuel dont Figma fournit une version claire et une version sombre. */
export function ImageTheme({ clair, sombre, alt = '', className = '' }: Props) {
  return (
    <>
      <img src={clair} alt={alt} className={`${className} seulement-clair`} />
      <img src={sombre} alt={alt} className={`${className} seulement-sombre`} />
    </>
  )
}
