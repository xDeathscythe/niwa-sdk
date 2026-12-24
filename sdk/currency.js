// The only place that knows how an amount of money is stored and written. Niwa keeps integers in the unit that Stripe
// charges (docs.stripe.com/currencies) and turns them into decimals only for people, feeds and PayPal.
// Never take the unit from Intl: browsers write RSD without decimals, but 1.500 RSD is 150000 at the payment provider.
const none=new Set(['BIF','CLP','DJF','GNF','JPY','KMF','KRW','MGA','PYG','RWF','VND','VUV','XAF','XOF','XPF'])
const three=new Set(['BHD','IQD','JOD','KWD','LYD','OMR','TND'])
// Two decimals at Stripe, but always 00.
const whole=new Set(['ISK','UGX'])
// People write these without decimals unless there are some.
const plain=new Set(['RSD','HUF','TWD','ISK','UGX'])

export const digits=currency=>none.has(currency)?0:three.has(currency)?3:2
/** The smallest amount that can be charged. Card networks take three-decimal currencies in steps of ten. */
export const step=currency=>whole.has(currency)?100:three.has(currency)?10:1

export const toMajor=(amount,currency)=>amount/10**digits(currency)
export const toMinor=(value,currency)=>Math.round(Number((Number(value)*10**digits(currency)).toPrecision(15)))
/** A calculated amount, such as a tax or a percentage, in a chargeable step. */
export const toStep=(amount,currency)=>Math.round(amount/step(currency))*step(currency)
/** True when `value` can be stored and charged without rounding. */
export const exact=(value,currency)=>{
  const amount=toMinor(value,currency)
  return Number.isSafeInteger(amount) && amount%step(currency)===0 && Math.abs(toMajor(amount,currency)-Number(value))<1e-9
}
/** "1500.00": for providers, files and tools. */
export const decimal=(amount,currency)=>toMajor(amount,currency).toFixed(digits(currency))
/** The step of a number field, such as "0.01". */
export const fieldStep=currency=>String(toMajor(step(currency),currency))

/** A decimal amount in the reader's language: 1.500 RSD, 1.500,50 RSD, 32,00 €. */
export function price(value,currency,locale,options){
  const amount=toMinor(value,currency),places=plain.has(currency) && amount%10**digits(currency)===0?0:digits(currency)
  return new Intl.NumberFormat(locale,{style:'currency',currency,minimumFractionDigits:places,maximumFractionDigits:places,...options}).format(value)
}
export const money=(amount,currency,locale,options)=>price(toMajor(amount,currency),currency,locale,options)
