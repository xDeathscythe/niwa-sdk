export interface PageOptions {base:string;store:string;slug:string}
export declare function publishedContent(settings:PageOptions & {origin?:string;signal?:AbortSignal}):Promise<{
  storeId:string;slug:string;origin:string;target:string;publishedAt:string;
  content:{kind?:'article';author?:string;language:string;title:string;description:string;body:string;question:string;answer:string;cta:string}
}|null>
export declare function mountContent(root:HTMLElement,options:PageOptions):{
  ready:Promise<boolean>;refresh():Promise<boolean>;destroy():void
}
