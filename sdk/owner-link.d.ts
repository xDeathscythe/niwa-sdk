/** Server only. After authenticating the owner, redirect them to the one-use link within 60 seconds. */
export declare function ownerLink(options:{base:string;store:string;token:string}):Promise<string>
