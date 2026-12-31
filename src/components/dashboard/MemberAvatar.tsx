type AvatarSize = 'xs' | 'sm' | 'md' | 'lg'

const SIZE_CLASSES: Record<AvatarSize, string> = {
  xs: 'h-5 w-5 rounded-md text-[9px]',
  sm: 'h-7 w-7 rounded-lg text-[10px]',
  md: 'h-9 w-9 rounded-xl text-xs',
  lg: 'h-11 w-11 rounded-xl text-sm'
}

export function MemberAvatar({
  username,
  avatarUrl,
  size = 'md',
  className = ''
}: {
  username: string | null
  avatarUrl: string | null
  size?: AvatarSize
  className?: string
}) {
  const base = `flex shrink-0 items-center justify-center border border-white/10 bg-ink-800 font-semibold text-slate-300 ${SIZE_CLASSES[size]} ${className}`

  if (avatarUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={avatarUrl}
        alt={username ? `${username} avatar` : 'Member avatar'}
        className={`${base} object-cover`}
      />
    )
  }

  return <span className={base}>{(username ?? '?').slice(0, 1).toUpperCase()}</span>
}
