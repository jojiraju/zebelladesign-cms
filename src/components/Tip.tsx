import Tooltip, { type TooltipProps } from '@mui/material/Tooltip'
import type { ReactElement } from 'react'

/** Espresso + champagne look so MUI tooltips match the rest of the CMS. */
const slotProps: TooltipProps['slotProps'] = {
  tooltip: {
    sx: {
      bgcolor: '#2b1a20', color: '#f3e3c3', fontFamily: 'inherit', fontSize: '0.72rem', fontWeight: 500, letterSpacing: '0.02em',
      px: 1.25, py: 0.6, borderRadius: '8px', border: '1px solid rgba(200,164,106,.25)', boxShadow: '0 8px 24px -8px rgba(26,15,19,.45)',
    },
  },
  arrow: { sx: { color: '#2b1a20' } },
}

/**
 * MUI tooltip with the CMS styling. Set `wrap` when the child can be disabled: browsers fire no hover events on a
 * disabled button, so it gets a span around it to hold the tooltip.
 */
export function Tip({ title, children, placement = 'top', wrap = false }: { title: string; children: ReactElement; placement?: TooltipProps['placement']; wrap?: boolean }) {
  return (
    <Tooltip title={title} placement={placement} arrow enterDelay={250} enterTouchDelay={500} disableInteractive slotProps={slotProps}>
      {wrap ? <span className="inline-flex">{children}</span> : children}
    </Tooltip>
  )
}
