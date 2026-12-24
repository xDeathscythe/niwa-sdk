// Answers queries from the example content on this computer, in the form of the Sanity API.
// `npm run dev` starts it at SANITY_API_HOST until a project is connected.
import { createServer } from 'node:http'
import { queryDemo } from '../sanity/demo.ts'

createServer(async (request, response) => {
  let body = ''
  request.setEncoding('utf8')
  for await (const part of request) body += part
  try {
    const { query, params = {} } = JSON.parse(body)
    const result = await queryDemo(query, params)
    response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ result }))
  } catch (error) {
    response.writeHead(400, { 'content-type': 'application/json' }).end(JSON.stringify({ error: error.message }))
  }
}).listen(Number(new URL(process.env.SANITY_API_HOST).port), '127.0.0.1')
