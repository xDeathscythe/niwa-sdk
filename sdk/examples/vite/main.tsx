import {useEffect,useRef,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {mountNiwa,priceLabel,groupOffers,type Catalog} from '@niwachat/sdk'

function Shop() {
  const widget = useRef<ReturnType<typeof mountNiwa> | null>(null)
  const [catalog,setCatalog] = useState<Catalog>()
  const [error,setError] = useState(false)
  useEffect(() => {
    const base = import.meta.env.VITE_NIWA_BASE
    const store = import.meta.env.VITE_NIWA_STORE
    if (!base || !store) throw new Error('Set VITE_NIWA_BASE and VITE_NIWA_STORE')
    const current = mountNiwa({base,store})
    widget.current = current
    current.ready.then(data => {
      if (widget.current !== current) return
      if (!data) return setError(true)
      setCatalog(data)
      const params = new URLSearchParams(location.search)
      const selected = params.get('niwa_offer') || params.get('product')
      if (selected && data.products.some(p => p.id === selected || p.variant?.groupId === selected)) current.open(selected)
    })
    return () => {current.destroy(); widget.current = null}
  },[])
  if (error) return <p role="alert">The shop is unavailable. Please try again later.</p>
  if (!catalog) return <p role="status">Loading the collection…</p>
  return <main>
    {/* The owner can change these two parts from chat. See "Let the owner edit the site from chat" in AGENTS.md. */}
    <div data-niwa-announcement hidden />
    <h1 data-niwa-slot="shop-title">{catalog.store.name}</h1>
    <p>{catalog.store.policy}</p>
    {groupOffers(catalog.products).map(([p]) => <button key={p.id} onClick={() => widget.current?.open(p.variant?.groupId || p.id)}>
      {p.image && <img alt={p.imageAlt || ''} src={p.image} />}
      <b>{p.title}</b>
      <span>{p.variant ? 'Choose options' : priceLabel(p)}</span>
      <span aria-hidden="true">↗</span>
    </button>)}
  </main>
}
createRoot(document.getElementById('app')!).render(<Shop/>)
