export interface MeasurementPermission {
  clickIds?:{consent:true}
  ga4?:{consent:true;clientId:string}
  meta?:{consent:true;browserId:string}
}
export interface NiwaOptions {base: string; store: string; analyticsConsent?: boolean; measurement?:MeasurementPermission}
/** One line of the site's own cart. `productId` is the Niwa product ID; `key` is whatever the site needs to find the line again. */
export interface SiteCartLine {productId:string; quantity:number; key?:unknown}
/**
 * Connect the cart a site already has (WooCommerce, Shopify or custom). Niwa checks the product, choice, stock and price first,
 * then calls these functions in the visitor's browser and reads the cart back after every change.
 */
export interface SiteCart {
  read(): SiteCartLine[] | Promise<SiteCartLine[]>
  add(product:Product, quantity:number): unknown
  update(line:SiteCartLine, quantity:number): unknown
  remove(line:SiteCartLine): unknown
  /** The connected shop owns reminder consent and delivery. Sync runs only after a confirmed change.
   * Recheck consent on the shop server. An empty list stops reminders. */
  recovery?: {
    hasConsent(): boolean | Promise<boolean>
    sync(items: Array<{productId:string; quantity:number}>): void | Promise<void>
  }
  /** Opens the site's own checkout when the visitor presses the button. Without it the cart shows no checkout button. */
  checkout?(): unknown
}
export interface WidgetOptions extends NiwaOptions {
  /** CSS selector of the element that should contain the chat instead of a floating launcher. */
  target?:string
  /** Set false to disable same-tab chat and cart continuity. */
  sessionStorage?: boolean
  cart?: SiteCart
  onBook?: (bookingService?:string) => void
  locale?: string
  product?: string
  consent?: boolean
  labels?: Partial<Record<'pay'|'free'|'showMore'|'added'|'cartFailed'|'cartUpdated'|'removed'|'opening'|'stay'|'notify'|'notified'|'required'|'invalidEmail'|'invalidPhone'|'consentRequired'|'choiceRequired'|'invalidNumber'|'bookingMeet'|'bookingReview'|'bookingUpdates'|'coupon'|'applyCode'|'couponError'|'download'|'subscription'|'categories'|'separate'|'source'|'launch'|'close'|'browse'|'cart'|'contact'|'message'|'send'|'loading'|'empty'|'add'|'out'|'details'|'book'|'choose'|'confirm'|'booked'|'holdTime'|'heldUntil'|'paymentHint'|'paymentPending'|'checkPayment'|'holdExpired'|'slotUnavailable'|'bookingCancelled'|'paymentUnknown'|'none'|'checkout'|'email'|'agree'|'saved'|'track'|'yes'|'no'|'failed'|'remove'|'more'|'less'|'handoff'|'waiting'|'human'|'retrying'|'delivery'|'pickup'|'country'|'subtotal'|'shipping'|'tax'|'total'|'retry'|'leadConsent'|'couponConsent'|'skip'|'leadDone'|'continue'|'service'|'select'|'available'|'backorder'|'options'|'view'|'saveCart'|'channel'|'localReminder'|'stopAnyTime'|'reminderConsent'|'cartSaved'|'stopReminders'|'remindersStopped'|'cartRestored'|'cartChanged'|'restoreFailed'|'reminderError'|'discount'|'shippingDiscount'|'voiceLanguage'|'voiceAuto'|'voiceConsent'|'realtimeConsent'|'dictateConsent'|'voiceListening'|'voiceMuted'|'voiceProcessing'|'voiceSpeaking'|'voiceDraftFull'|'voiceCall'|'voiceEnd'|'voiceDictate'|'voiceStop'|'voiceMicFailed'|'voiceConnecting'|'voiceEnded'|'voiceFailed'|'voiceMute'|'voiceUnmute',string>>
}
export interface Product {
  backorders?: 'notify' | 'yes'
  id: string; storeId: string; title: string; description: string; price: number; currency: string
  regularPrice?:number; saleEndsAt?:string; gallery?:string[]
  image: string; imageAlt?: string; url: string; stock: number; kind: 'product' | 'service'; durationMinutes?: number; updatedAt: string; source?: string
  variant?: {groupId:string; options:Array<{name:string; value:string}>; sku?:string}
}
export interface Store {id: string; name: string; url: string; currency: string; policy: string}
export interface Transaction {requestId: string; visitId?: string}
export interface BookingRequest extends Transaction {
  memberId?:string; name?:string; phone?:string; answers?:Record<string,string|boolean>; whatsAppConfirmation?:boolean; bookingLocale?:string
  productId:string; slot:string; email:string; expectedTotal?:number; forLeadForm?:boolean; bookingUpdates?:boolean; meetConsent?:true
}
export type Booking =
  | {id:string; status:'confirmed'|'cancelled'|'expired'}
  | {id:string; status:'pending_payment'; checkout:{
      id:string; url:string; status:'pending'|'approved'; total:number; currency:string; expiresAt:string
    }}
export interface LeadSettings {
  enabled:boolean; mode:'card'|'chat'; trigger:'immediate'|'after_delay'|'after_first_user_msg'|'ai_only'
  trigger_delay_ms:number; partial_submit:boolean; completion_text:string
  completion_media_url:string; completion_media_type:'image'|'video'|''
}
export interface LeadQuestion {
  id:string; label:string; required:0|1; placeholder:string
  type:'text'|'textarea'|'number'|'email'|'phone'|'choice_single'|'choice_multi'|'appointment'
  options:Array<{label:string;value:string}>
  appointment:{service_ids:string[];team_member_ids:string[]}
  validation?:{min:number|null;max:number|null;regex?:string}
}
export interface LeadInput {consent:true;locale:string}
export interface LeadStep {
  completed:boolean; question?:LeadQuestion|null; progress?:{current:number;total:number}
  error?:string; mode?:string; partial_submitted?:boolean
}
export interface WidgetSize {x:number;y:number;width:number;height:number;panelWidth:number;panelHeight:number}
export interface WidgetPreferences {
  experimentPaths?: string[]
  agency?: {topics:string[]; bookingLabel:string; bookingNote?:string; phoneHint?:string; more:string; details:string; privacy?:string}
    & ({bookingUrl:string; bookingService?:never} | {bookingService:string; bookingUrl?:never})
  on?: boolean; launch?: string; label?: string; theme?: string; greet?: string; placeholder?: string
  catalog?: boolean; cornerDesktop?: string; cornerTablet?: string; cornerPhone?: string
  avatar?: string; labelColor?: string; placeholderColor?: string; center?: boolean; full?: boolean; lang?: string
  arrowColor?: string; sizes?: Partial<Record<'desktop'|'tablet'|'phone', WidgetSize>>
  handoff?: boolean
  voice?: {enabled:true;local:boolean;realtime?:true;fish?:true;maxSeconds:number}
  recovery?: {channels:Array<'email'|'whatsapp'>} & ({localOnly:true}|{localOnly:false;testId:string})
  leadForm?: LeadSettings
  attention?: Record<string,unknown>
  leave?: Record<string,unknown>
}
export interface Handoff {human:boolean; waiting:boolean; replies:Array<{id:number;text:string}>; cursor:number}
export interface VoiceCall {callId:string; expiresAt:string; maxSeconds:number; sdp?:string; setup?:VoiceSetup}
/** What a browser needs to open Fish Audio's socket: a one-time token and the start of the session. */
export interface VoiceSetup {url:string;token:string;session:Record<string,unknown>;greeting:string}
export interface VoiceCommand {n:number;do:'result'|'say'|'note'|'typed';id?:string;text:string}
export interface VoiceTurn {
  text:string; language:string; reply?:string; products?:Product[]; audio?:string
  human?:boolean; leadForm?:boolean; actions?:VisitorAction[]
}
export type Delivery = {method:'digital'} | {method:'pickup'} | {method:'ship';country:string;postalCode?:string}
export interface DeliveryPolicy {pickup:boolean;zones:Array<{country:string;shipping:number;taxBps:number;minDays?:number;maxDays?:number;freeFrom?:number;rateBasis?:'weight'|'value';rates?:Array<{from:number;price:number}>}>;automaticTax?:boolean;currencyDisplay?:'symbol'|'code'|'name'}
export interface Cart {items:Array<{productId:string; quantity:number}>;delivery?:Delivery;coupon?:string}
export interface Quote {subtotal:number;shipping:number;tax:number;total:number;currency:string;delivery:Delivery;discount?:number;shippingDiscount?:number;interval?:'month'|'year';eta?:{minDays:number;maxDays:number};backorders?:Cart['items']}
export type SaveCart = {testId?:string;items:Cart['items'];locale:string;consent:true;sdp?:string;productId?:string} & ({email:string;phone?:never}|{phone:string;email?:never})
export interface RestoredCart {items:Cart['items'];changed:boolean;expiresAt:string}
export interface Commerce {
  bookingMeet?:boolean
  bookingUpdates?:boolean
  categories:Array<{id:string;parentId:string|null;name:string;productIds:string[]}>
  formats:Array<{productId:string;format:'digital'|'subscription';interval?:'month'|'year'}>
  coupons:boolean
  promotions:Array<{code:string;type:'percent'|'fixed_cart'|'fixed_product';amount:number;min:number;freeShipping:boolean;eligible?:string[];expiresAt:string}>
}
export interface Catalog {commerce?:Commerce;store:Store; products:Product[]; widget?:WidgetPreferences;delivery:DeliveryPolicy}
export interface MerchantAnswer {text:string;productId?:string;url?:string;updatedAt:string}
export type MerchantEvidence =
  | {field:'answer';value:MerchantAnswer}
  | {field:'variant';productId:string;value:NonNullable<Product['variant']>}
  | {field:'title'|'description';productId:string;value:string}
  | {field:'price';productId:string;value:{amount:number;currency:string;durationMinutes?:number;requiresPayment?:boolean}}
  | {field:'stock';productId:string;value:{quantity:number}|{available:true}}
  | {field:'slots';productId:string;value:{slots:string[];hasMore:boolean;requiresStorefrontCheck:true}}
  | {field:'delivery';value:DeliveryPolicy & {currency:string;productIds:string[]}}
  | {field:'policy';value:string}
/** Steps the Hub has checked for this visitor. `offer` is the product as sold right now. */
export type VisitorAction =
  | {type:'add'|'set'; productId:string; quantity:number; offer?:Product}
  | {type:'cart'} | {type:'checkout'}
  | {type:'page'; url:string; title:string}
  | {type:'booking'; productId?:string; memberId?:string; offer?:Product}
  | {type:'notify'; product:string; email?:string}
export interface ChatReply {reply:string; page?:string; source?:MerchantAnswer; products:Product[]; human?:boolean; waiting?:boolean; paused?:boolean; leadForm?:boolean; actions?:VisitorAction[]
  /** Addresses in the reply that come from the owner's own data. Show any other foreign address as plain text. */
  links?:string[]}
export interface ChatTurn {
  locale?:string
  /** What this page can carry out, and its current cart. Leave `cart` out when the site's cart could not be read. Actions outside this list are never returned. */
  client:{can:Array<'cart'|'site_cart'|'page'|'booking'|'notify'>; cart?:Cart['items']; service?:string; page?:string; group?:string}
  /** Abort it to cancel. A new message in the same session also replaces the running one. */
  signal?:AbortSignal
  /** Product cards and finished sentences while the answer is being written. The returned reply replaces them. */
  onPreview?(frame:{products?:Product[]; text?:string}):void
}
export interface NiwaApi {
  readonly session:string
  askMerchant(input:{productIds:string[];question:string}):Promise<{storeId:string;checkedAt:string;status:'evidence'|'unknown';evidence:MerchantEvidence[]}>
  catalog(): Promise<Catalog>
  enterPage(catalog:Catalog): Promise<boolean>
  product(id:string): Promise<Product>
  related(id:string): Promise<Product[]>
  topic(index:number): Promise<{reply:string;page?:string;products:Product[]}>
  chat(message:string, productId?:string, turn?:ChatTurn): Promise<ChatReply>
  voiceStart(input:{mode:'call'|'dictate';locale:string;consent:true;sdp?:string;origin?:string;productId?:string;client?:ChatTurn['client']}):Promise<VoiceCall>
  voiceTurn(input:{callId:string;pcm:string;productId?:string;client?:ChatTurn['client'];signal?:AbortSignal}):Promise<VoiceTurn>
  voicePing(callId:string,signal?:AbortSignal,after?:number,reports?:Array<Record<string,unknown>>,client?:ChatTurn['client']):Promise<{active:true;commands?:VoiceCommand[];events?:Array<{seq:number;role?:'user'|'assistant';text?:string;products?:Product[];leadForm?:boolean;actions?:VisitorAction[]}>}>
  voiceEnd(callId:string):Promise<{ended:true}>
  handoff(after?:number): Promise<Handoff>
  replies(after?:number): Promise<Handoff>
  withdrawMeasurement(): Promise<void>
  track(type:'page_view'|'chat_open'|'bubble_shown'|'bubble_clicked'|'action_button_clicked'|'exit_shown'|'exit_opened'|'engaged_view'|'blog_read'): Promise<unknown> | undefined
  track(type:'scroll_depth',productId:undefined,depth:number): Promise<unknown> | undefined
  track(type:'product_view'|'recommendation_impression',productId:string): Promise<unknown> | undefined
  track(type:'product_checkout_click'): Promise<unknown> | undefined
  track(type:'add_to_cart',productId:string,quantity:number): Promise<unknown> | undefined
  slots(id:string,memberId?:string): Promise<{slots:string[]; members?:Array<{id:string;name:string}>; buffer?:number
    form?:{askName:boolean;askPhone:boolean;confirmWhatsApp?:boolean;note:string;questions:Array<{id:string;label:string;type:'text'|'textarea'|'date'|'select'|'checkbox';required:boolean;options?:string[]}>}}>
  visit(input:{ref:string; productId?:string; consent:true}): Promise<{visitId:string}>
  lead(email:string,consent:true): Promise<unknown>
  askForProduct(input:{product:string;email:string;consent:true}): Promise<unknown>
  leadStart(input:LeadInput): Promise<LeadStep>
  leadStatus(input:LeadInput): Promise<LeadStep>
  leadAnswer(input:LeadInput & {questionId:string;answer:string|string[]}): Promise<LeadStep>
  book(input:BookingRequest): Promise<Booking>
  quote(input:Cart): Promise<Quote>
  readonly savedCartActive:boolean
  saveCart(input:SaveCart): Promise<{saved:true}>
  updateCart(items:Cart['items']): Promise<{saved:boolean}>
  stopCart(): Promise<{saved:false}>
  restoreCart(token:string): Promise<RestoredCart>
  checkout(input:Transaction & Cart & {expectedTotal?:number}): Promise<{id:string;url:string;status:string;total:number;currency:string;backorders?:Cart['items']}>
}
export declare function createNiwa(options:NiwaOptions): NiwaApi
export declare function mountNiwa(options:WidgetOptions): {ready:Promise<Catalog|undefined>; open(id?:string):Promise<void>; close():void;
  /** The product a single-page site shows now. The next opening starts with it. */
  setProduct(id?:string):void
  /** Pass true when the same store mounts again at once. The next mount continues the conversation. */
  destroy(again?:boolean):void}
export declare function priceLabel(product:Pick<Product,'price'|'currency'|'durationMinutes'>,locale?:string): string
export declare function groupOffers(offers:Product[]): Product[][]
export declare function offerName(offer:Product): string
