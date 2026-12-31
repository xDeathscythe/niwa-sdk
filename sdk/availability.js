export const canBackorder=p=>p.source==='native' && p.kind==='product' && (p.backorders==='notify'||p.backorders==='yes')
export const orderable=p=>p.stock>0 || canBackorder(p)
