/**
 * Date-folder naming: `YYYY-MM-DD-NN`.
 *
 * The sequence is derived from the folders that already exist in the
 * workspace, not from plugin state. Creating `2026-12-08-03` by hand therefore
 * makes the next session `2026-12-08-04`, which keeps the invariant users can
 * see in their own file manager.
 */
const DATE_FOLDER_RE = /^(\d{4})-(\d{2})-(\d{2})-(\d{2,})$/

/** Local-time date stamp for one Date. */
export function dateStamp(date = new Date()) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function isDateFolderName(name) {
  return DATE_FOLDER_RE.test(String(name))
}

/**
 * @param {string} name
 * @returns {{stamp:string, sequence:number}|null}
 */
export function parseDateFolderName(name) {
  const match = DATE_FOLDER_RE.exec(String(name))
  if (!match) return null
  return {
    stamp: `${match[1]}-${match[2]}-${match[3]}`,
    sequence: Number(match[4]),
  }
}

/**
 * Pick the next folder name for `now` from the folder names already present.
 * Sequence numbers are at least two digits; `100` simply stays `100`.
 *
 * @param {Iterable<string>} names
 * @param {Date} [now]
 */
export function nextDateFolderName(names, now = new Date()) {
  const stamp = dateStamp(now)
  let max = 0
  for (const name of names) {
    const parsed = parseDateFolderName(name)
    if (!parsed || parsed.stamp !== stamp) continue
    if (Number.isFinite(parsed.sequence) && parsed.sequence > max) max = parsed.sequence
  }
  return `${stamp}-${String(max + 1).padStart(2, '0')}`
}
