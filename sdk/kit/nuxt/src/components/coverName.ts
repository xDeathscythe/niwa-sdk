/** The cover has the same name in the list and on its page, so the browser moves it from one to the other. */
export const coverName = (id: string) => `cover-${id.replace(/[^a-zA-Z0-9_-]/g, '')}`
