import { defineCliConfig } from 'sanity/cli'
import { dataset, projectId, studioPath } from './sanity/project.ts'

export default defineCliConfig({
  api: { projectId, dataset },
  project: { basePath: studioPath },
  // The Studio reads both names in the browser, where process.env does not exist.
  vite: (config) => ({
    ...config,
    define: {
      ...config.define,
      'process.env.SANITY_PROJECT_ID': JSON.stringify(projectId),
      'process.env.SANITY_DATASET': JSON.stringify(dataset),
    },
  }),
})
