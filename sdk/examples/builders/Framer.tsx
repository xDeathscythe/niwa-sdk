import {Niwa} from '@niwachat/sdk/react'

export default function NiwaAssistant({origin='http://127.0.0.1:4317',store='atelier'}) {
  return <Niwa base={origin} store={store}/>
}
