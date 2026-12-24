declare global {
  namespace App {
    interface Locals {
      /** An editor looks at unpublished content. */
      draft: boolean
    }
  }
}

export {}
