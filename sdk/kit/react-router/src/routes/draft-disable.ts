import { stopPreview } from '../server/preview.ts'

// The Studio opens the address, the bar on the page sends a form.
export const loader = () => stopPreview()
export const action = () => stopPreview()
