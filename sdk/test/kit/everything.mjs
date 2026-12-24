// One page with every section, link and media kind, for the comparison between platforms.
const image=(id,extra={})=>({_type:'picture',asset:{_type:'reference',_ref:id},alt:'Pots & "plants" <on> a terrace',...extra})
const block=(children,extra={})=>({_type:'block',_key:'b'+Math.abs(JSON.stringify(children).length),style:'normal',markDefs:[],...extra,children:children.map(([text,...marks],i)=>({_type:'span',_key:'s'+i,text,marks}))})
const link=(kind,value,extra={})=>({_type:'link',_key:kind,kind,label:'To '+kind,...value,...extra})

export function everything(images){
  const [first,second]=images
  const cropped=image(second,{crop:{_type:'sanity.imageCrop',top:0.1,bottom:0.05,left:0.2,right:0},hotspot:{_type:'sanity.imageHotspot',x:0.7,y:0.4,width:0.3,height:0.3}})
  const links=[link('page',{page:{_ref:'services'},anchor:'care'}),link('url',{url:'https://example.org/a?b=1&c=2'},{newTab:true}),link('email',{email:'ana@example.com'}),link('phone',{phone:'+39 (055) 12-34'}),link('file',{file:{asset:{_ref:'file-1'}}}),link('page',{page:{_ref:'not-published'}},{_key:'gone',label:'Gone'})]
  const rich=[
    block([['Plain, '],['bold','strong'],[' and '],['both','strong','em'],[' with '],['code()','code'],[' & <b>no html</b>.']]),
    block([['Heading two']],{style:'h2'}),block([['Heading three']],{style:'h3'}),block([['A quote\nin two lines']],{style:'blockquote'}),
    block([['One']],{listItem:'bullet',level:1}),block([['One a']],{listItem:'bullet',level:2}),block([['Two']],{listItem:'bullet',level:1}),
    block([['First']],{listItem:'number',level:1}),block([['Second']],{listItem:'number',level:1}),
    block([['See '],['the services','m1'],[' or '],['this site','m2'],[' or '],['nothing','m3'],['.']],{markDefs:[
      {_key:'m1',_type:'textLink',kind:'page',page:{_ref:'services'}},{_key:'m2',_type:'textLink',kind:'url',url:'https://example.org/',newTab:true},{_key:'m3',_type:'textLink',kind:'page',page:{_ref:'not-published'}}]}),
    {_type:'media',_key:'inline',kind:'image',image:image(first)}
  ]
  const section=(type,value)=>({_type:type,_key:type,...value})
  const media=(kind,value={})=>({_type:'media',kind,image:image(first),width:1600,height:900,...value})
  return [
    {_id:'file-1',_type:'sanity.fileAsset',url:'https://cdn.sanity.io/files/testproj/production/guide.pdf'},
    {_id:'file-2',_type:'sanity.fileAsset',url:'https://cdn.sanity.io/files/testproj/production/turn.riv'},
    {_id:'file-3',_type:'sanity.fileAsset',url:'https://cdn.sanity.io/files/testproj/production/turn.json'},
    {_id:'video-1',_type:'mux.videoAsset',playbackId:'playback123',data:{aspect_ratio:'16:9'}},
    {_id:'everything',_type:'page',language:'en',path:'/everything/über-uns',title:'Every section & "more"',seo:{metaTitle:'All of it',noIndex:true},serveMarkdown:true,sections:[
      section('hero',{heading:'Every <section>',text:'Text & more',layout:'cover',links,media:{_type:'media',kind:'image',image:cropped}}),
      section('richTextSection',{anchor:'text',heading:'Rich text',body:rich}),
      section('mediaText',{heading:'Beside',side:'left',body:rich.slice(0,1),links:links.slice(0,2),media:media('mux',{mux:{asset:{_ref:'video-1'}}})}),
      section('mediaSection',{caption:'A caption',width:'full',media:media('rive',{animation:{asset:{_ref:'file-2'}},loop:true})}),
      {...section('mediaSection',{width:'wide',media:media('lottie',{animation:{asset:{_ref:'file-3'}}})}),_key:'lottie'},
      section('gallery',{heading:'Gallery',items:[{...image(first),_key:'g1'},{...cropped,_key:'g2'},{...image(first,{alt:'ignored',decorative:true}),_key:'g3'}]}),
      section('cards',{heading:'Cards',text:'Under the cards',items:[{_key:'c1',heading:'With all',text:'Text',image:cropped,link:links[0]},{_key:'c2',heading:'Alone'},{_key:'c3',heading:'Dead link',link:links[5]}]}),
      section('quotes',{heading:'Quotes',items:[{_key:'q1',quote:'Fine.',person:'Ana',position:'Owner',image:image(first)},{_key:'q2',quote:'Good.',person:'Bo'}]}),
      section('logos',{heading:'Logos',items:[{...image(first),_key:'l1'},{...image(second),_key:'l2'}]}),
      section('stats',{heading:'Numbers',items:[{_key:'s1',value:'12',label:'years'},{_key:'s2',value:'3%',label:'rest'}]}),
      section('questions',{heading:'Questions',items:[{_key:'f1',question:'Why?',body:rich.slice(0,1)},{_key:'f2',question:'How </script>?',body:rich.slice(5,6)}]}),
      section('callToAction',{heading:'Come',text:'Now',links:links.slice(2,4)}),
      section('contact',{anchor:'write',heading:'Write',text:'To us'}),
      section('latestArticles',{heading:'About water',count:2,category:{_ref:'category-water'}}),
      section('offers',{heading:'Offers',text:'From the shop',count:2})]}
  ]
}
const product=(id,title,price,extra)=>({id,storeId:'demo',title,description:'Made here.',price,stock:1,kind:'product',source:'native',image:'',imageAlt:'',url:'https://shop.example/?product='+id,...extra})
/** The public answer of the Hub for one store. RSD has decimals at the payment provider and none in a browser. */
export const store={store:{id:'demo',name:'Demo',url:'https://shop.example/',currency:'RSD'},products:[
  product('bowl-s','Bowl',150000,{variant:{groupId:'bowl'},image:'https://shop.example/bowl.jpg',imageAlt:'A bowl'}),product('bowl-l','Bowl',240000,{variant:{groupId:'bowl'}}),
  product('bad','Bad link',100,{url:'javascript:alert(1)'}),product('vase','Vase & lid',320050),product('third','Third',1000)]}
