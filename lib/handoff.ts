// Pass a Solana Pay link between screens without the router decoding it.
// Route params get percent-decoded, which would break the link's encoding.
const links = new Map<string, string>()
let n = 0

export function stashLink(url: string) {
  const id = `l${++n}`
  links.set(id, url)
  return id
}

export function readLink(id: string | undefined) {
  return (id && links.get(id)) || ''
}
