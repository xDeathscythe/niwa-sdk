import { createRouter } from '@tanstack/react-router'
import { ErrorPage } from './components/error-page.tsx'
import { routeTree } from './routeTree.gen.ts'

export const getRouter = () => createRouter({ routeTree, defaultErrorComponent: ErrorPage })
