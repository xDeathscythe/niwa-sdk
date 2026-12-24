import {createNiwa,priceLabel,groupOffers,offerName} from '@niwachat/sdk'
import {Niwa} from '@niwachat/sdk/react'

export const dynamic = 'force-dynamic'

export default async function Store() {
  const base = process.env.NEXT_PUBLIC_NIWA_BASE
  const store = process.env.NEXT_PUBLIC_NIWA_STORE
  if (!base || !store) throw new Error('Set NEXT_PUBLIC_NIWA_BASE and NEXT_PUBLIC_NIWA_STORE')
  const catalog = await createNiwa({base,store}).catalog()
  return <main style={{maxWidth:1240,margin:'auto'}}>
    <h1 style={{font:'clamp(42px,7vw,90px) Georgia',letterSpacing:'-.05em',marginBottom:12}}>{catalog.store.name}</h1>
    <p style={{font:'16px/1.6 system-ui',marginBottom:40}}>{catalog.store.policy}</p>
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(230px,100%),1fr))',gap:24}}>
      {groupOffers(catalog.products).map(group => {
        const [p] = group
        return <article key={p.id}>
        {p.image && <img src={p.image} alt={p.imageAlt || ''} referrerPolicy="no-referrer" style={{width:'100%',aspectRatio:'4/3',objectFit:'cover'}}/>}
        <h2 style={{font:'28px Georgia'}}>{p.title}</h2>
        {group.map(offer => <p key={offer.id}>
          <a style={{color:'inherit'}} href={offer.url}>{offerName(offer)}</a>{' '}
          <strong>{priceLabel(offer,'en')}</strong>{offer.stock < 1 ? ' · Sold out' : ''}
        </p>)}
        <p style={{font:'15px/1.5 system-ui'}}>{p.description}</p>
      </article>})}
    </div>
    <Niwa base={base} store={store}/>
  </main>
}
