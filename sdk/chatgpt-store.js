// Where the ChatGPT sign-in of niwa-ai lives: one file that only this user can read. The host id is a file of its own, so a
// sign-in that is copied to a server never takes this computer's id along.
import {execFileSync} from 'node:child_process'
import {randomUUID} from 'node:crypto'
import {chmodSync,mkdirSync,readFileSync,renameSync,rmSync,statSync,writeFileSync} from 'node:fs'
import {homedir} from 'node:os'
import {dirname,join} from 'node:path'
import {setTimeout as sleep} from 'node:timers/promises'

const windows=process.platform==='win32'
export const folder=()=>join(windows?process.env.APPDATA||join(homedir(),'AppData','Roaming'):process.env.XDG_CONFIG_HOME||join(homedir(),'.config'),'niwa')
export const defaultFile=()=>process.env.NIWA_CHATGPT_FILE||join(folder(),'chatgpt.json')

let sid
/** Windows has no file mode: the inherited rights go, and this user alone gets the file. */
function onlyMe(path){
  if(!windows)return chmodSync(path,0o600)
  const tool=name=>join(process.env.SystemRoot,'System32',name)
  sid??=/S-1-[\d-]+/.exec(execFileSync(tool('whoami.exe'),['/user','/fo','csv','/nh'],{encoding:'utf8',windowsHide:true}))[0]
  execFileSync(tool('icacls.exe'),[path,'/inheritance:r','/grant:r','*'+sid+':F'],{stdio:'ignore',windowsHide:true})
}

/** A file that was copied here can have the rights of its new folder. */
export function protect(file){
  try{onlyMe(file)}catch{/* No file yet, or a folder that only root may change. */}
}

export function read(file){
  let text
  try{text=readFileSync(file,'utf8')}catch(error){
    if(error.code==='ENOENT')return {}
    throw error
  }
  try{return JSON.parse(text)}catch{throw Error('The sign-in file '+file+' is damaged. Delete it and connect again.')}
}

/** Whole or not at all: a crash leaves the old file. */
export function write(file,value){
  mkdirSync(dirname(file),{recursive:true,mode:0o700})
  const next=file+'.'+randomUUID()+'.tmp'
  try{
    writeFileSync(next,'',{mode:0o600,flag:'wx'})
    onlyMe(next)
    writeFileSync(next,JSON.stringify(value,null,1)+'\n',{flush:true})
    // A virus scanner can hold a file on Windows for a moment.
    for(let tries=10;;tries--)try{renameSync(next,file);return}catch(error){
      if(!tries || !['EPERM','EACCES','EBUSY'].includes(error.code))throw error
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,50)
    }
  }catch(error){
    rmSync(next,{force:true})
    throw error
  }
}

const STALE=60000
/** One process at a time changes the tokens. A lock that a killed process left behind ends after a minute. */
export async function withLock(file,work){
  const lock=file+'.lock',end=Date.now()+2*STALE
  for(;;){
    try{writeFileSync(lock,'',{flag:'wx',mode:0o600});break}catch(error){
      if(!['EEXIST','EPERM'].includes(error.code) || Date.now()>end)throw error
      const age=Date.now()-(statSync(lock,{throwIfNoEntry:false})?.mtimeMs??Date.now())
      if(age>STALE)rmSync(lock,{force:true})
      await sleep(100)
    }
  }
  try{return await work()}finally{rmSync(lock,{force:true})}
}

export function hostId(){
  const file=join(folder(),'host-id')
  try{return readFileSync(file,'utf8').trim()}catch{/* The first time on this computer. */}
  mkdirSync(folder(),{recursive:true,mode:0o700})
  try{writeFileSync(file,'urn:uuid:'+randomUUID()+'\n',{flag:'wx',mode:0o600})}catch(error){if(error.code!=='EEXIST')throw error}
  return readFileSync(file,'utf8').trim()
}
