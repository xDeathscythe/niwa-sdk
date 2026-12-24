export function footer(origin,store,service){
  return service?'<script type="module" src="'+origin+'/native-embed.js" data-store="'+store+'" data-service="'+service+'"></script>':
    '<script defer src="'+origin+'/embed.js" data-store="'+store+'"></script>'
}
