// Pieces of GROQ that several queries share. Every query receives $language.
import { defaultLanguage, languageIds } from './languages.ts'

const base = (id: string) => `string::split(${id}, "__")[0]`
/** IDs a document can have in the language of the page. */
const inLanguage = (id: string) => `[${base(id)}, ${base(id)} + "__" + $language]`
/** IDs of the same document in every language. */
export const everyLanguage = (id: string) =>
  `[${[base(id), ...languageIds.map((language) => `${base(id)} + "__${language}"`)].join(', ')}]`

/** The value in the language of the page, or in the default language. */
export const localized = (field: string) =>
  `coalesce(${languageIds.map((id) => `select($language == "${id}" => ${field}["${id}"])`).join(', ')}, ${field}["${defaultLanguage}"])`

// A link points at one document. The reader gets its translation, or the original when there is none.
const target = `"path": page->{"path": coalesce(*[_id in ${inLanguage('^._id')} && language == $language][0].path, path)}.path`
const linkFields = `kind, anchor, url, email, phone, newTab, "file": file.asset->url, ${target}`
export const linkQuery = `{_key, label, ${linkFields}}`

export const pictureQuery = `{_key, _type, "alt": select(decorative == true => "", alt), crop, hotspot,
  "asset": asset->{_id, url, "width": metadata.dimensions.width, "height": metadata.dimensions.height, "preview": metadata.lqip}}`

export const mediaQuery = `{_key, _type, kind, loop, width, height, image${pictureQuery}, "file": animation.asset->url${
  // kit:mux
  ', "video": mux.asset->{playbackId, "ratio": data.aspect_ratio}' +
  // /kit:mux
  ''
}}`

export const richTextQuery = `[]{..., _type == "block" => {markDefs[]{_key, _type, ${linkFields}}}, _type == "media" => ${mediaQuery}}`
