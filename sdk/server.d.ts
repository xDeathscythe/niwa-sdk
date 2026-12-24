export declare function serverConnection(options:{base:string;store:string;token:string}):{
  catalog():Promise<{storeId:string;offers:ReadonlyArray<Record<string,unknown>>}>
  chat(data:{message:string;session:string;productId?:string}):Promise<{reply:string;products:ReadonlyArray<Record<string,unknown>>;human?:boolean}>
}
