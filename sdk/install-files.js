import {lstatSync,mkdirSync,readFileSync,renameSync,unlinkSync,writeFileSync} from 'node:fs'
import {dirname,isAbsolute,join,relative,resolve,sep} from 'node:path'
import {randomUUID} from 'node:crypto'

function inspect(input,create=false,maxBytes=Infinity){
  const file=relative(process.cwd(),resolve(input))
  if(!file || isAbsolute(file) || file==='..' || file.startsWith('..'+sep) ||
      input.split(/[\\/]/).includes('..') || file.split(sep).some(p=>/[:\0]|[. ]$/.test(p)))
    throw Error('Choose a path inside the current project')
  let path='.'
  for(const part of file.split(sep)){
    path=join(path,part)
    const stat=lstatSync(path,{throwIfNoEntry:false})
    if(stat?.isSymbolicLink())throw Error('Refusing to follow a linked path: '+path)
    if(path!==file){
      if(stat && !stat.isDirectory())throw Error('Expected a directory at '+path)
      if(!stat && create)mkdirSync(path)
    }else if(stat){
      if(!stat.isFile() || stat.nlink!==1)throw Error('Expected an ordinary unlinked file at '+file)
      if(stat.size>maxBytes)throw Error('File exceeds the installation size limit')
      const bytes=readFileSync(file)
      const original=bytes.toString('utf8')
      if(!bytes.equals(Buffer.from(original)) || original.includes('\0'))throw Error('Expected UTF-8 text in '+file)
      return {file,original,mode:stat.mode & 0o777}
    }
  }
  return {file,original:null,mode:0o600}
}

export function planFile(file,edit,maxBytes){
  const record=inspect(file,false,maxBytes)
  return {...record,next:edit(record.original),...(maxBytes!==undefined && {maxBytes})}
}

function check({file,original,maxBytes},create=false){
  if(inspect(file,create,maxBytes).original!==original)throw Error(file+' changed during setup')
}

function apply(record){
  const {file,original,next,mode}=record
  check(record,next!==null)
  if(next===null)return unlinkSync(file)
  if(original===null)return writeFileSync(file,next,{flag:'wx',mode})
  const temp=join(dirname(file),'.niwa-'+randomUUID()+'.tmp')
  writeFileSync(temp,next,{flag:'wx',mode})
  try {
    check(record)
    renameSync(temp,file)
  } catch(error){
    unlinkSync(temp)
    throw error
  }
}

export function commit(edits,write,log=console.log){
  const changes=edits.filter(edit=>edit.original!==edit.next)
  if(new Set(edits.map(e=>e.file)).size!==edits.length)throw Error('Choose distinct installation files')
  for(const edit of edits){
    check(edit)
    const {file,next,original}=edit
    if(next===original)log('Already installed in '+file)
    else if(!write)log('Dry run. Add --write to '+(next===null?'remove ':original===null?'create ':'update ')+file)
  }
  if(!write)return
  const done=[]
  try {
    for(const record of changes){
      apply(record)
      done.push(record)
    }
  }catch(error){
    for(const change of done.reverse()){
      try {apply({...change,original:change.next,next:change.original})}
      catch {console.error('Check '+change.file+' manually. Its contents changed during rollback.')}
    }
    throw error
  }
  for(const {file,next} of done)log((next===null?'Removed ':'Updated ')+file)
}
