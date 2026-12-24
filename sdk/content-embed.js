import {mountContent} from './content.js'
const base=new URL(import.meta.url).origin
for(const root of document.querySelectorAll('[data-niwa-page][data-store]')){
  mountContent(root,{base,store:root.dataset.store,slug:root.dataset.niwaPage})
}
