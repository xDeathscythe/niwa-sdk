import type { Config } from '@react-router/dev/config'

export default {
  appDirectory: 'src',
  // Pages do not load the browser router, so nothing asks for a list of routes.
  routeDiscovery: { mode: 'initial' },
} satisfies Config
