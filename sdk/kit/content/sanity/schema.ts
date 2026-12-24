import { documents } from './documents.ts'
import { objects } from './objects.ts'
import { sectionSchemas } from './sections.ts'
import { submission } from './submission.ts'

export const schemaTypes = [...documents, ...objects, ...sectionSchemas, submission]
