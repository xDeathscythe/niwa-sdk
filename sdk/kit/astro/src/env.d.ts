/// <reference types="astro/client" />
/// <reference types="@sanity/astro/module" />

declare namespace App {
  interface Locals {
    /** An editor looks at unpublished content. */
    draft: boolean
  }
}
