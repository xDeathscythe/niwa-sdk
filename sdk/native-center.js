// Use the original centered launcher. Leave host booking controls in place and move only the closed pill.
export function centerRules({h,y},panel,mobile){
  const closed='.niwa-widget .niwa-center'
  const base=closed+'{bottom:'+y+'px;max-width:calc(100vw - 24px);height:'+h+'px}'
  const compact=closed+':not(.niwa-center--open){bottom:max('+y+'px,var(--niwa-booking-clearance,0px))}'+
    closed+':not(.niwa-center--open) .niwa-center__pill{height:'+(h-2)+'px}'+
    closed+' .niwa-center__label{min-width:0;overflow:hidden;text-overflow:ellipsis}'
  const open=mobile?'':closed+'.niwa-center--open{width:min('+panel.w+'px,calc(100vw - 24px));height:'+panel.h+'px;max-height:var(--niwa-flyout-max-height,85vh)}'
  return base+compact+open
}

export function clearBookingButton(shell,store,config,signal){
  const buttons=[...document.querySelectorAll('[data-niwa-booking]')].filter(el=>el.dataset.niwaBooking===store)
  if(!buttons.length || !signal)return
  const update=()=>{
    const device=matchMedia('(max-width:480px)').matches?'mobile':matchMedia('(max-width:1024px)').matches?'tablet':'desktop'
    if(!shell.isConnected || shell.matches('.niwa-center--open,.niwa-center--closing'))return
    const {h,y}=config['launcher_'+device]
    const w=shell.getBoundingClientRect().width
    const left=(document.documentElement.clientWidth-w)/2
    let clearance=0
    for(const button of buttons){
      if(getComputedStyle(button).position!=='fixed')continue
      const rect=button.getBoundingClientRect()
      if(rect.width && rect.height && rect.right+8>left && rect.left<left+w+8 &&
        rect.bottom+8>innerHeight-y-h && rect.top<innerHeight-y+8)
        clearance=Math.max(clearance,innerHeight-rect.top+8)
    }
    shell.style.setProperty('--niwa-booking-clearance',clearance+'px')
  }
  window.addEventListener('resize',update,{signal})
  const observer=new ResizeObserver(update)
  observer.observe(shell)
  for(const button of buttons)observer.observe(button)
  signal.addEventListener('abort',()=>observer.disconnect(),{once:true})
}
