// niwa create FOLDER --framework NAME
// Writes a new website from the layers of kit/. The platform names its layers in kit.json and comes last,
// so a file of the platform replaces a file with the same name.
import {cpSync,existsSync,mkdirSync,readFileSync,readdirSync,renameSync,writeFileSync} from 'node:fs'
import {basename,join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {parseArgs} from 'node:util'
import {endpoint} from './api.js'

const kit=fileURLToPath(new URL('kit/',import.meta.url))
const json=path=>JSON.parse(readFileSync(path,'utf8'))
/** Every folder with a kit.json is a platform: {next:{title,layers,…},…}. */
export const platforms=Object.fromEntries(readdirSync(kit).filter(name=>existsSync(join(kit,name,'kit.json')))
  .map(name=>[name,json(join(kit,name,'kit.json'))]))
export const usage='niwa create FOLDER --framework '+Object.keys(platforms).join('|')+' [--store ID] [--base ORIGIN]'

// npm leaves some dotfiles out of a package, so the kit stores .gitignore as dot-gitignore.
function restoreDots(dir){
  for(const entry of readdirSync(dir,{withFileTypes:true})){
    const name=entry.name.replace(/^dot-/,'.')
    if(name!==entry.name)renameSync(join(dir,entry.name),join(dir,name))
    if(entry.isDirectory())restoreDots(join(dir,name))
  }
}
const sorted=value=>Object.fromEntries(Object.entries(value).sort(([a],[b])=>a<b?-1:1))

export function create(folder,{framework,store,base='https://hub.niwachat.com'}){
  if(!Object.hasOwn(platforms,framework??''))throw Error('Choose --framework '+Object.keys(platforms).join(', '))
  if(!folder)throw Error('Name the folder of the new website')
  // Checks both values the same way as the chat does.
  if(store!==undefined)endpoint({base,store})
  const target=resolve(folder)
  if(existsSync(target) && readdirSync(target).some(name=>name!=='.git'))throw Error('Choose an empty folder. '+target+' already has files.')
  mkdirSync(target,{recursive:true})
  const {layers,...about}=platforms[framework]
  const parts=[...layers,framework]
  // These are joined from all layers below.
  const joined=['package.json','AGENTS.md','kit.json']
  for(const part of parts)
    cpSync(join(kit,part),target,{recursive:true,filter:path=>!joined.some(name=>path===join(kit,part,name))})
  restoreDots(target)
  const packages=parts.map(part=>join(kit,part,'package.json')).filter(existsSync).map(json)
  const merged=key=>Object.assign({},...packages.map(item=>item[key]))
  const name=basename(target).toLowerCase().replace(/[^a-z0-9._-]+/g,'-').replace(/^[._-]+|[._-]+$/g,'')||'site'
  const {scripts,dependencies,devDependencies,...own}=packages.at(-1)
  writeFileSync(join(target,'package.json'),JSON.stringify({...own,name,scripts:merged('scripts'),
    dependencies:sorted(merged('dependencies')),devDependencies:sorted(merged('devDependencies'))},null,2)+'\n')
  writeFileSync(join(target,'kit.json'),JSON.stringify(about,null,2)+'\n')
  // The guides name the files of this platform.
  const guide=readFileSync(join(kit,'content/AGENTS.md'),'utf8').replace('<!-- framework -->',()=>readFileSync(join(kit,framework,'AGENTS.md'),'utf8').trim())
  const named=text=>text.replace(/\{\{(\w+)\}\}/g,(_,key)=>{
    if(!about.paths[key])throw Error(framework+'/kit.json has no path for '+key)
    return about.paths[key]
  })
  writeFileSync(join(target,'AGENTS.md'),named(guide))
  const skills=join(target,'.claude/skills')
  for(const skill of readdirSync(skills)){
    const file=join(skills,skill,'SKILL.md')
    writeFileSync(file,named(readFileSync(file,'utf8')))
  }
  if(store!==undefined)writeFileSync(join(target,'.env'),'NIWA_STORE='+store+'\nNIWA_BASE='+new URL(base).origin+'\n')
  return target
}

export function run(args){
  const {values,positionals}=parseArgs({args,allowPositionals:true,options:{
    framework:{type:'string'},store:{type:'string'},base:{type:'string'},help:{type:'boolean'}
  }})
  if(values.help||!positionals.length){
    console.log(usage)
    if(!values.help)process.exitCode=1
    return
  }
  if(positionals.length>1)throw Error('Name one folder')
  const target=create(positionals[0],values)
  console.log('Created '+target+'\n\nNext:\n  cd '+positionals[0]+'\n  npm install\n  npm run dev      the site with example content, no account needed\n  npm run setup    connects your own Sanity project')
}
