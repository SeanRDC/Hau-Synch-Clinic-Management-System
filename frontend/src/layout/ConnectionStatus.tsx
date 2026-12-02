// Warns the station in the top bar when live updates from the clinic server are not arriving.
import { useLive } from '@/live/liveContext'
import type { LiveStatus } from '@/live/liveSocket'
import { cn } from '@/lib/utils'

type TroubleStatus = Exclude<LiveStatus, 'connected'>

const LABELS: Record<TroubleStatus, string> = {
  connecting: 'Connecting to clinic server…',
  offline: 'Clinic server offline · retrying',
}

const DETAILS: Record<TroubleStatus, string> = {
  connecting: 'Live updates start once the server answers.',
  offline: 'Changes made at other stations will not appear until the connection returns.',
}

const DOT_CLASSES: Record<TroubleStatus, string> = {
  connecting: 'bg-warning',
  offline: 'bg-danger',
}

/**
 * Nothing while the station is connected. Otherwise a coloured dot, with the details shown
 * on hover or keyboard focus.
 */
export function ConnectionStatus({ className }: { className?: string }) {
  const { status } = useLive()
  if (status === 'connected') return null

  return (
    <div className={cn('group relative', className)}>
      <button
        type="button"
        aria-describedby="connection-details"
        className={cn(
          'flex size-8 items-center justify-center rounded-full border bg-card outline-none focus-visible:ring-2 focus-visible:ring-ring',
          status === 'offline' && 'border-danger/40',
        )}
      >
        <span aria-hidden="true" className={cn('size-2.5 rounded-full', DOT_CLASSES[status])} />
        <span role="status" className="sr-only">
          {LABELS[status]}
        </span>
      </button>

      <div
        id="connection-details"
        role="tooltip"
        className="pointer-events-none invisible absolute top-full right-0 z-50 mt-2 w-64 rounded-md border bg-popover px-3 py-2 text-[13px] text-popover-foreground opacity-0 shadow-md transition-opacity group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100"
      >
        <p className={cn('font-medium', status === 'offline' && 'text-danger')}>{LABELS[status]}</p>
        <p className="mt-0.5 text-muted-foreground">{DETAILS[status]}</p>
      </div>
    </div>
  )
}
