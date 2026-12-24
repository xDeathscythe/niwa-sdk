import type {ReactNode} from 'react'

export default function Layout({children}:{children:ReactNode}) {
  return <html lang="en"><body style={{background:'#faf8f4',margin:'5vw',color:'#2e2923'}}>{children}</body></html>
}
