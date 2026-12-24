export interface AppointmentConfig {
  origin:string; eventTypeId:number; phoneField:string; bookingUrl:string; file:string; regionPhoneCode?:string
}
export declare function appointmentHandler(options:AppointmentConfig): (req:{method:string;path:string;body?:unknown;ip?:string;get(name:string):string|undefined;is(type:string):string|false|null},res:{set(headers:Record<string,string>):unknown;status(n:number):unknown;json(data:unknown):unknown})=>Promise<unknown>
